/**
 * Ideas (docs/ideas.md): one folder of ideas for the whole app. On the left the ideas in the folder that is open, or the list of
 * folders to open; in the centre the idea being written; on the right a second one beside it. The list, the editors and the way of
 * saving are documentForge's (`shared/workspace`, `shared/folder`).
 */
import { DocumentFolder } from "../../../shared/folder/documentFolder";
import { FolderBackend, type Invoke } from "../../../shared/folder/folderBackend";
import { checkIdeasGuard } from "../../../shared/folder/folderGuard";
import { isHiddenPath, baseName, foldKey, parentOf } from "../../../shared/pathRules";
import { EditorPanels, SLOTS, type Slot } from "../../../shared/workspace/editorPanels";
import { FileTree } from "../../../shared/workspace/fileTree";
import { defaultWidths, divider, fitWidths, type Widths } from "../../../shared/workspace/layout";
import { followOutsideChanges } from "../../../shared/workspace/outsideChanges";
import { loadView, saveView, viewKey } from "../../../shared/workspace/viewState";
import { windowsNameProblem } from "../../core/windowsNames";
import { button } from "../kit/button";
import { el, fill } from "../kit/dom";
import type { AppModel } from "../model";
import { ideasIcon } from "./ideasIcons";
import { IDEAS_NAME } from "./ideasName";

const APP_NAME = "Story Studio";
const KEEP_VIEW_AFTER_MS = 400;
const natural = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** What the menus reach while Ideas is open. */
export interface IdeasScreen {
	find(replace: boolean): void;
	/** False when a text box has the keyboard, and its own undo should answer. */
	undoRedo(id: "undo" | "redo"): boolean;
}

interface Working {
	folder: DocumentFolder;
	backend: FolderBackend;
	name: string;
	viewKey: string;
}

/** An idea's name: its file's, without the extension. */
const ideaName = (path: string): string => baseName(path).replace(/\.(md|markdown)$/i, "");
const message = (e: unknown): string => (e as { message?: string })?.message ?? String(e);

/** Why a new idea or folder can't have this name, or null. */
export function nameProblem(name: string, taken: (name: string) => boolean): string | null {
	if (/[/\\]/.test(name)) return "A name can’t have / or \\ in it.";
	const windows = windowsNameProblem(name);
	if (windows) return `That can’t be used: ${windows}.`;
	if (isHiddenPath(name)) return "A name can’t start with a dot.";
	if (checkIdeasGuard({ op: "create-file", path: `${name}/a.md` }) !== null) return "That name is kept for the app.";
	return taken(name) ? "That name is already used here." : null;
}

/** Draws Ideas in `host` and opens the last folder used. Returns what to call when the stage shows something else. */
export function mountIdeas(host: HTMLElement, model: AppModel): () => void {
	const { controller, notices } = model;
	const access = controller.ideas;
	let working: Working | null = null;
	let widths: Widths | null = null;
	let folders: string[] = [];
	/** The left panel shows the folders to open, not the ideas. */
	let choosing = true;
	let rootKey: string | null = null;
	let gone = false;

	/** How the screen was arranged is kept with this computer's other settings, as a project's is. */
	const viewInvoke: Invoke = async (cmd, args) => {
		const { key, text } = args as { key: string; text?: string };
		return cmd === "view_get" ? controller.machine.get(`project-ui/${key}`) : controller.machine.set(`project-ui/${key}`, text!);
	};
	const reveal = (path: string): void => void access.reveal(path).catch((e) => notices.notify({ kind: "error", text: `Could not show ${ideaName(path)}: ${message(e)}` }));

	/** Opening, leaving and making things run one at a time. */
	let last: Promise<unknown> = Promise.resolve();
	const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
		const run = last.then(task, task);
		last = run.catch(() => undefined);
		return run;
	};

	// ------------------------------------------------------------------------------- the parts
	const title = el("h1", { class: "sf-ideas-title" });
	const actions = el("div", { class: "sf-ideas-actions" });
	const nameBox = el("div", { class: "sf-ideas-namebox" });
	const note = el("p", { class: "df-tree-note sf-muted" });
	const treeHost = el("div", { class: "df-tree sf-scroll" });
	const folderList = el("div", { class: "sf-ideas-folders sf-scroll", attrs: { role: "listbox", "aria-label": "Folders" } });
	const head = el("header", { class: "df-tree-head" }, button({ iconElement: ideasIcon("back"), tooltip: "Back to Projects", onClick: () => void leave() }), title, actions);
	const left = el("nav", { class: "df-tree-panel", attrs: { "aria-label": IDEAS_NAME } }, head, nameBox, note, treeHost, folderList);
	const hosts: Record<Slot, HTMLElement> = { main: el("section", { class: "df-panel df-panel--main" }), secondary: el("section", { class: "df-panel df-panel--secondary" }) };

	const drawn = (): Widths => fitWidths(widths ?? defaultWidths(window.innerWidth), window.innerWidth);
	const layOut = (): void => {
		const w = drawn();
		left.style.width = `${w.tree}px`;
		hosts.secondary.style.width = `${w.secondary}px`;
	};
	const setWidth = (side: keyof Widths) => (px: number): void => {
		widths = fitWidths({ ...drawn(), [side]: px }, window.innerWidth);
		layOut();
		keepView();
	};
	window.addEventListener("resize", layOut);

	const panels = new EditorPanels(hosts, {
		notices,
		icon: (name) => ideasIcon(name),
		appName: APP_NAME,
		empty: { main: "The idea you choose or add opens here.", secondary: "Open a second idea here, to see two side by side: right-click it in the list." },
		nameOf: ideaName,
		reveal,
		read: (path) => working!.backend.read(path),
		onChange: () => {
			tree.draw();
			keepView();
		},
	});
	const tree = new FileTree(treeHost, {
		icon: (name, size) => ideasIcon(name, size),
		text: { label: IDEAS_NAME, empty: "There are no ideas in this folder yet.", openMain: "Open in Main Editor", openSecondary: "Open in Secondary Editor" },
		nameOf: (row) => (row.kind === "file" ? ideaName(row.path) : row.name),
		open: (slot, path) => void panels.open(slot, path),
		reveal,
		where: (path) => panels.where(path),
		onExpand: () => keepView(),
	});

	// ------------------------------------------------------------------------------- the left panel
	function drawLeft(): void {
		const list = choosing || !working;
		title.textContent = list ? IDEAS_NAME : working!.name;
		title.title = list ? "" : working!.name;
		const open = button({ iconElement: ideasIcon("folder-open"), tooltip: "Open Folder", onClick: () => void showFolders(!choosing) });
		open.classList.toggle("is-active", list);
		open.setAttribute("aria-pressed", String(list));
		fill(actions, working ? open : null, list ? button({ iconElement: ideasIcon("folder-plus"), tooltip: "New Folder", onClick: newFolder }) : button({ iconElement: ideasIcon("add"), tooltip: "New Idea", onClick: newIdea }));
		treeHost.hidden = list;
		folderList.hidden = !list;
		note.textContent = !list && working!.folder.truncated ? "This folder is too big to list in full, so some ideas are missing here." : "";
		if (!list) return;
		fill(
			folderList,
			...folders.map((name) => {
				const here = name === working?.name;
				return el("button", { class: `sf-ideas-folder${here ? " is-here" : ""}`, attrs: { type: "button", role: "option", "aria-selected": String(here) }, on: { click: () => void openFolder(name) } }, ideasIcon("folder", 18), el("span", { class: "df-row-name", text: name }));
			}),
			folders.length === 0 ? el("p", { class: "df-tree-empty sf-muted", text: "There are no folders here yet. Make one to start keeping ideas in it." }) : null,
		);
	}
	folderList.addEventListener("keydown", (e) => {
		const rows = [...folderList.querySelectorAll<HTMLElement>("button")];
		const at = rows.indexOf(e.target as HTMLElement);
		const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[e.key];
		if (to === undefined || at < 0) return;
		e.preventDefault();
		rows[Math.max(0, Math.min(rows.length - 1, to))]?.focus();
	});

	async function showFolders(show: boolean): Promise<void> {
		fill(nameBox);
		choosing = show;
		if (show) {
			try {
				folders = (await access.folders()).sort(natural.compare);
			} catch (e) {
				folders = [];
				notices.notify({ kind: "error", key: "ideas-folders", text: `The folders could not be listed: ${message(e)}` });
			}
		}
		if (!gone) drawLeft();
	}

	/** A box for a new name, at the top of the list. Return makes it; Escape, or leaving it empty, doesn't. */
	function askName(label: string, taken: (name: string) => boolean, make: (name: string) => Promise<void>): void {
		const input = el("input", { class: "sf-rename-input", attrs: { type: "text", "aria-label": label, placeholder: label, spellcheck: "false" } });
		const problem = el("div", { class: "sf-rename-problem", attrs: { role: "alert" } });
		const check = (): string | null => {
			const name = input.value.trim();
			const why = name ? nameProblem(name, taken) : null;
			problem.textContent = why ?? "";
			input.toggleAttribute("aria-invalid", why !== null);
			return why;
		};
		input.addEventListener("input", check);
		input.addEventListener("keydown", (e) => {
			if (e.key === "Escape") fill(nameBox);
			else if (e.key === "Enter" && !e.isComposing) {
				const name = input.value.trim();
				if (check() !== null) return;
				fill(nameBox);
				if (name) void inTurn(() => make(name)).catch((err) => notices.notify({ kind: "error", text: `Could not make “${name}”: ${message(err)}` }));
			} else return;
			e.preventDefault();
		});
		input.addEventListener("blur", () => void (input.value.trim() === "" && input.isConnected && fill(nameBox)));
		fill(nameBox, input, problem);
		input.focus();
	}

	function newFolder(): void {
		askName("New Folder", (name) => folders.some((f) => foldKey(f) === foldKey(name)), async (name) => {
			if (gone) return;
			await access.createFolder(name);
			await enter(name);
		});
	}

	function newIdea(): void {
		const at = working;
		if (!at) return;
		const taken = (name: string): boolean => at.folder.entries().some((e) => parentOf(e.path) === "" && foldKey(e.path) === foldKey(`${name}.md`));
		askName("New Idea", taken, async (name) => {
			if (at !== working) return;
			await at.backend.createDocument(`${name}.md`);
			await at.folder.relist();
			tree.setEntries(at.folder.entries());
			await panels.open("main", `${name}.md`);
			tree.show(`${name}.md`);
		});
	}

	// ------------------------------------------------------------- how the screen is arranged
	let viewTimer: ReturnType<typeof setTimeout> | undefined;
	let restoring = false;
	const saveViewNow = async (): Promise<void> => {
		clearTimeout(viewTimer);
		viewTimer = undefined;
		if (working) await saveView(viewInvoke, working.viewKey, { ...(widths ? { widths } : {}), main: panels.pathIn("main"), secondary: panels.pathIn("secondary"), expanded: tree.expandedFolders() });
	};
	function keepView(): void {
		if (restoring || !working) return;
		clearTimeout(viewTimer);
		viewTimer = setTimeout(() => void saveViewNow(), KEEP_VIEW_AFTER_MS);
	}

	// ------------------------------------------------------------------------------ the folder
	/** Saves and closes both ideas, remembering what was open. False when text could be neither saved nor kept. */
	async function closeFolder(): Promise<boolean> {
		await saveViewNow();
		restoring = true; // closing the panels is not the author's arrangement
		try {
			if (!(await panels.closeAll())) return false;
			working = null;
			panels.setFolder(null);
			return true;
		} finally {
			restoring = false;
		}
	}

	const openFolder = (name: string): Promise<void> =>
		inTurn(async () => {
			if (gone) return;
			if (name === working?.name) return showFolders(false);
			await enter(name);
		}).catch(async (e) => {
			notices.notify({ kind: "error", key: "ideas-folder", text: `“${name}” could not be opened: ${message(e)}` });
			await showFolders(true);
		});

	async function enter(name: string): Promise<void> {
		// Rust keeps the old folder until everything in it is saved and closed, so no save can land in the new one.
		if (!(await closeFolder())) return;
		const info = await access.useFolder(name);
		const backend = new FolderBackend(access.invoke, {
			guard: checkIdeasGuard,
			onLateWriteRecovery: (path, kept) => notices.notify({ kind: "warning", key: `late:${path}`, sticky: true, text: `Another program changed ${ideaName(path)} just as it was saved. What it wrote is kept at ${kept}.`, actions: [{ label: "Reveal", onClick: () => reveal(kept), dismiss: false }] }),
		});
		const folder = await DocumentFolder.open(backend, { appName: APP_NAME });
		const key = await viewKey(info.root);
		const view = await loadView(viewInvoke, key);
		working = { folder, backend, name: info.name, viewKey: key };
		choosing = false;
		restoring = true;
		try {
			panels.setFolder(folder);
			if (view.widths) widths = view.widths;
			tree.setEntries(folder.entries());
			tree.setExpanded(view.expanded ?? []);
			fill(nameBox);
			drawLeft();
			layOut();
			for (const slot of SLOTS) {
				const path = view[slot];
				// An idea that has gone since is not worth a message.
				if (path && folder.entries().some((e) => e.kind === "file" && foldKey(e.path) === foldKey(path))) await panels.open(slot, path, { focus: slot === "main" });
			}
		} finally {
			restoring = false;
		}
		if (rootKey) await controller.machine.set(`project-ui/${rootKey}`, JSON.stringify({ folder: info.name })).catch(() => undefined);
		if (!info.watching) notices.notify({ kind: "warning", key: "ideas-watching", sticky: true, text: `${APP_NAME} can’t hear of changes other programs make in this folder. A save still never overwrites one.` });
	}

	/** Saves and closes everything, then goes back to the start screen. False when text could be neither saved nor kept: it stays open. */
	const leave = (): Promise<boolean> =>
		inTurn(async () => {
			if (gone) return true;
			if (!(await closeFolder())) return false;
			await access.close().catch(() => undefined);
			model.ideasOpen = false;
			model.touch("project"); // the stage draws the start screen, which disposes of this one
			return true;
		});

	async function start(): Promise<void> {
		const at = await access.location();
		if (at) rootKey = await viewKey(at.root);
		await showFolders(true);
		const stored = rootKey ? await controller.machine.get(`project-ui/${rootKey}`).catch(() => null) : null;
		let lastFolder: unknown;
		try {
			lastFolder = (JSON.parse(stored ?? "{}") as { folder?: unknown }).folder;
		} catch {
			/* nothing remembered */
		}
		if (!gone && typeof lastFolder === "string" && folders.includes(lastFolder)) await enter(lastFolder);
	}

	// ---------------------------------------------------------------------- the rest of the app
	controller.guest = { leave };
	controller.onIdeasBatch = followOutsideChanges({
		current: () => working,
		panels,
		relisted: () => {
			if (!working) return;
			tree.setEntries(working.folder.entries());
			if (!choosing) drawLeft();
		},
		appName: APP_NAME,
	});
	model.ideas = {
		find: (replace) => panels.find(replace),
		undoRedo: (id) => {
			if (document.activeElement instanceof HTMLInputElement) return false;
			panels[id]();
			return true;
		},
	};
	model.touch("nav"); // the menus: Find is on here
	fill(
		host,
		el("div", { class: "sf-titlebar", attrs: { "data-tauri-drag-region": "" } }),
		el("main", { class: "sf-ideas df-panels" }, left, divider("Width of the list", 1, () => drawn().tree, setWidth("tree")), hosts.main, divider("Width of the secondary editor", -1, () => drawn().secondary, setWidth("secondary")), hosts.secondary),
	);
	drawLeft();
	layOut();
	void inTurn(start).catch((e) => {
		notices.notify({ kind: "error", key: "ideas-folder", text: `The last folder could not be opened: ${message(e)}` });
		void showFolders(true);
	});

	return () => {
		gone = true;
		clearTimeout(viewTimer);
		window.removeEventListener("resize", layOut);
		controller.guest = null;
		controller.onIdeasBatch = undefined;
		model.ideas = null;
	};
}
