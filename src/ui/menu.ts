import { openFormattingGuide } from "../../shared/guide/guide";
import { archiveCodexItem } from "../core/codex";
import { libraryChapterPath } from "../core/paths";
import { insertWriting, onWritingChange, writingState } from "./editor/lastWriting";
import { archiveChapterAndTidy } from "./faces/novelTab";
import type { AppModel } from "./model";
import { openRenameCodex } from "./screens/renameCodex";
import { openNewProject } from "./screens/start";
import { openSettings } from "./screens/settings";
import { isThemeModeOpen, themeModeFind, themeModeFlip, toggleThemeMode } from "./themeMode/themeMode";

/** Items that need a project open. */
const NEEDS_PROJECT = ["new-chapter", "close-project", "find", "replace", "flip-face", "toggle-lore", "backup-now", "settings", "archive", "rename", "theme-mode", "typewriter-scrolling"];
/** While the theme mode is open (Brief 25, decision 188): the real window is hidden and inert, so everything that acts on it is off, and so is Settings, so Appearance can't change under the sandbox. */
const OFF_IN_THEME_MODE = ["new-chapter", "close-project", "toggle-lore", "backup-now", "settings", "archive", "rename", "typewriter-scrolling"];

/** Which of the app's own menu items apply now (Edit's Undo and Redo, Open and New Project, Quit are always on). */
export function menuState(model: AppModel): Record<string, boolean> {
	const running = model.running;
	const open = !!running;
	const writable = open && !running!.readOnlyReason;
	const sel = model.selection;
	const state: Record<string, boolean> = {};
	for (const id of NEEDS_PROJECT) state[id] = open;
	state["new-chapter"] = writable && !!model.nav.book;
	state["backup-now"] = writable;
	state["typewriter-scrolling"] = writable && !model.running!.settings.readOnly; // a setting: off where settings can't be changed
	state["archive"] = writable && !!sel && (sel.kind === "chapter" || sel.kind === "codex-note" || sel.kind === "codex-folder");
	state["rename"] = writable && !!sel;
	state["special-characters"] = open && writingState().state.ok; // the submenu (Brief 31): there is somewhere to put one
	if (isThemeModeOpen()) for (const id of OFF_IN_THEME_MODE) state[id] = false;
	return state;
}

/** The items with a tick, and whether it shows. */
export function menuChecks(model: AppModel): Record<string, boolean> {
	return { "typewriter-scrolling": model.typewriterLine() !== null };
}

const specialCharacters = (model: AppModel): string[] => model.running?.settings.values.typingSpecialCharacters ?? [];

/** Edit ▸ Special Characters: puts one in where the author last wrote, or says why it can't. Only the project's own characters. */
function putCharacter(model: AppModel, character: string): void {
	if (!specialCharacters(model).includes(character) || insertWriting(character)) return;
	const { state } = writingState();
	if (!state.ok) model.notices.notify({ kind: "warning", key: "special-characters", text: state.reason });
}

/** Sends the menu's state again even if nothing changed: the system flips a tick by itself on a click, and a refused change must put it back. */
let resendMenuState: () => void = () => undefined;

/** Tells Rust which items to grey out and which to tick. Called whenever what applies could have changed. */
export function syncMenuState(model: AppModel): () => void {
	let last = "";
	const send = (): void => {
		const state = menuState(model);
		const checked = menuChecks(model);
		const key = JSON.stringify([state, checked]);
		if (key === last) return;
		last = key;
		void model.controller.setMenuState(state, checked).catch(() => undefined);
	};
	// Edit ▸ Special Characters lists the open project's own characters. An empty list is sent too: the menu says there are none.
	let lastCharacters: string | null = null;
	const sendCharacters = (): void => {
		const characters = specialCharacters(model);
		const key = JSON.stringify(characters);
		if (key === lastCharacters) return;
		lastCharacters = key;
		void model.controller.setSpecialCharacters(characters).catch(() => undefined);
	};
	resendMenuState = () => ((last = ""), send());
	const sendAll = (): void => (sendCharacters(), send());
	// After everyone else has drawn: whether the chapter is covered is known only once the overview is up.
	let queued = false;
	const soon = (): void => {
		if (queued) return;
		queued = true;
		queueMicrotask(() => ((queued = false), sendAll()));
	};
	sendAll();
	const offModel = model.subscribe(["project", "nav", "face", "settings"], soon);
	const offWriting = onWritingChange(soon);
	return () => (offModel(), offWriting());
}

function renameSelection(model: AppModel): void {
	const sel = model.selection;
	if (!sel) return;
	const f2 = (selector: string): void => {
		requestAnimationFrame(() => {
			const row = document.querySelector<HTMLElement>(selector);
			if (!row) return void model.notices.notify({ kind: "warning", text: "That item isn't showing. Open its tab and try again." });
			row.focus();
			row.dispatchEvent(new KeyboardEvent("keydown", { key: "F2", bubbles: true }));
		});
	};
	const esc = (s: string): string => CSS.escape(s);
	if (sel.kind === "codex-note") return openRenameCodex(model, sel.path);
	if (sel.kind === "codex-folder") {
		if (sel.path) return openRenameCodex(model, sel.path);
		return f2(`.sf-codex-folder-header[data-key="${esc(sel.id)}"]`);
	}
	if (sel.kind === "chapter") {
		model.nav.face = "storyforge";
		model.nav.forgeTab = "novel";
		model.touch("face");
		return f2(`.sf-row[data-key="${esc(sel.filename)}"]`);
	}
	model.nav.face = "storyforge";
	model.nav.forgeTab = "series";
	model.touch("face");
	f2(`.sf-row[data-key="${esc(sel.book)}"]`);
}

async function archiveSelection(model: AppModel): Promise<void> {
	const sel = model.selection;
	const running = model.running;
	if (!sel || !running) return;
	const project = running.opened.project;
	await model.guard(async () => {
		if (sel.kind === "chapter") await archiveChapterAndTidy(model, sel.book, sel.filename);
		else if (sel.kind === "codex-note" || sel.kind === "codex-folder") {
			const key = sel.kind === "codex-note" ? sel.path : sel.id;
			const shown = sel.kind === "codex-note" ? sel.path : sel.path;
			const held = shown ? model.editors?.where(shown) : null;
			if (held && held !== "centre") await model.editors?.close(held);
			await archiveCodexItem(project, key);
			model.selection = null;
			model.touch("codex", "archive", "nav");
		}
	}, "archive that");
	void libraryChapterPath;
}

let closeDiagnostics: (() => void) | undefined;

/** The menu items the window answers. Returns true for the ones that replace the controller's own handling. */
export function handleMenu(model: AppModel, id: string): boolean {
	const requireProject = (): boolean => {
		if (model.running) return true;
		model.notices.notify({ kind: "warning", text: "Open a project first." });
		return false;
	};
	switch (id) {
		case "open-project":
			void model.openProject("open");
			return true;
		case "new-project":
			openNewProject(model);
			return true;
		case "close-project":
			if (requireProject()) void model.controller.teardown();
			return true;
		case "formatting-guide":
			openFormattingGuide();
			return true;
		case "settings":
			if (requireProject()) openSettings(model);
			return true;
		case "new-chapter":
			void model.addNextChapter();
			return true;
		case "find":
			if (!themeModeFind(false)) model.editors?.find(false);
			return true;
		case "replace":
			if (!themeModeFind(true)) model.editors?.find(true);
			return true;
		case "theme-mode":
			if (requireProject()) void toggleThemeMode(model);
			return true;
		case "typewriter-scrolling":
			if (requireProject()) void model.toggleTypewriter().finally(() => resendMenuState());
			return true;
		case "flip-face":
			if (requireProject() && !themeModeFlip()) model.flipFace(); // in the theme mode it flips the specimen, never the window under it
			return true;
		case "toggle-lore":
			if (requireProject()) model.toggleLoreSlot();
			return true;
		case "diagnostics":
			// Development builds only: Rust has no such item in a release, and this branch is removed from a release bundle.
			if (import.meta.env.DEV) {
				void import("../diagnostic/diagnostics").then((m) => (closeDiagnostics?.(), (closeDiagnostics = m.mountDiagnostics(model))));
			}
			return true;
		case "archive":
			void archiveSelection(model);
			return true;
		case "rename":
			renameSelection(model);
			return true;
		case "backup-now":
			void model.guard(async () => {
				const result = await model.controller.manualBackup("scope");
				model.notices.notify({ kind: "success", text: `Backed up ${result.fileCount} files to ${result.path}.`, actions: [{ label: "Reveal", onClick: () => void model.reveal(result.path), dismiss: false }] });
			}, "back up");
			return true;
		case "clear-recent":
			void model.clearRecent();
			return true;
		default:
			if (id.startsWith("recent:")) {
				void model.openRecent(Number(id.slice(7)));
				return true;
			}
			if (id.startsWith("char:")) {
				putCharacter(model, id.slice(5));
				return true;
			}
			return false;
	}
}
