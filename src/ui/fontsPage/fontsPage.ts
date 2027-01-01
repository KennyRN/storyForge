import { DEFAULT_PROJECT_SETTINGS, setSetting, type ProjectSettings } from "../../app/settings";
import { loadCodexTypesIntoRegistry } from "../../core/tagRegistry";
import { mountReadOnlyEditor, mountSpecimenEditor, openFind, openFindReplace, redo, undo, type MountedEditor } from "../../../shared/editor/editor";
import { applyAppearance } from "../appearance";
import { claimWriting } from "../editor/lastWriting";
import { mountChapterLengthBar } from "../faces/chapterLengthBar";
import { mountStorytellingFace } from "../faces/storytelling";
import { openDialog } from "../kit/dialog";
import { el, fill } from "../kit/dom";
import type { AppModel } from "../model";
import { forgetCovers } from "../overviews/cover";
import { buildControls } from "./controls";
import { RESET_KEYS, changedKeys } from "./rows";
import { SPECIMEN_NOVEL, buildSampleProject } from "./sampleProject";
import { SandboxModel } from "./sandboxModel";
import { FORMATTING_SAMPLE } from "./specimen/formatting";
import { SPECIMEN_CHAPTER_BODY } from "./specimen/prose";

/**
 * The Fonts page (Kenny, 1 January 2027; Settings ▸ Fonts): the storytelling side over a sample project, with one list of fonts and formatting colours in the right
 * panel. It is what remains of the theme mode (1.9.0 to 1.15.0). Changes show on the sample at once and nothing is written until Save, which writes only the changed
 * keys to `project.md`. The real window stays mounted underneath, hidden and inert, so leaving finds it as it was. The page never feeds the session recorder, and
 * opening or closing it does not end a session.
 */
interface Open {
	layer: HTMLElement;
	specimen: MountedEditor;
	dirty(): boolean;
	save(): Promise<boolean>;
	dispose(): void;
}
let current: Open | null = null;
let opening = false;

export const isFontsPageOpen = (): boolean => current !== null;

export async function openFontsPage(model: AppModel): Promise<void> {
	if (current || opening || !model.running) return;
	opening = true;
	try {
		await enter(model);
	} finally {
		opening = false;
	}
}

/** Edit ▸ Undo and Redo reach the sample chapter while the page is open. */
export function fontsPageUndoRedo(id: "undo" | "redo"): boolean {
	if (!current?.layer.contains(document.activeElement)) return false;
	return (id === "undo" ? undo : redo)(current.specimen.view);
}

/** Find and Find and Replace in the sample chapter while the page is open. */
export function fontsPageFind(replace: boolean): boolean {
	if (!current) return false;
	const { view } = current.specimen;
	view.focus();
	(replace ? openFindReplace : openFind)(view);
	return true;
}

/** Leaves at once, whatever has changed (a project closing under it). */
export function leaveFontsPageNow(model: AppModel): void {
	if (!current) return;
	const open = current;
	current = null;
	open.dispose();
	model.touch("nav", "settings"); // the settings touch draws the project's own fonts again
}

function requestLeave(model: AppModel): void {
	const open = current;
	if (!open) return;
	if (!open.dirty()) return leaveFontsPageNow(model);
	openDialog({
		title: "Leave the Fonts Page?",
		key: "fonts-leave",
		body: el("p", { text: "You have changed fonts or formatting colours, and haven’t saved them." }),
		buttons: [
			{ label: "Keep Editing", kind: "primary" },
			{ label: "Discard", onClick: () => leaveFontsPageNow(model) },
			{ label: "Save", onClick: async () => ((await open.save()) ? leaveFontsPageNow(model) : false) },
		],
	});
}

/** The sample chapter: its heading, a few invented lines that use every kind of formatting, then Kingsley's own text. */
function specimenText(): string {
	const end = SPECIMEN_CHAPTER_BODY.indexOf("\n\n");
	return `${SPECIMEN_CHAPTER_BODY.slice(0, end)}\n\n${FORMATTING_SAMPLE}${SPECIMEN_CHAPTER_BODY.slice(end)}`;
}

async function enter(real: AppModel): Promise<void> {
	const running = real.running;
	const stage = document.querySelector<HTMLElement>(".sf-stage");
	if (!running || !stage?.parentElement) return;
	const sample = await buildSampleProject();
	if (real.running !== running) return; // the project closed while the sample was being made
	// The page's working copy of the project's settings: what the sample is drawn from, live. The sample is a series, whatever the project is.
	const values: ProjectSettings = { ...structuredClone(running.settings.values), storyKind: "series", hideSeriesPane: false };
	let saved = structuredClone(values); // what the project held when the page opened or last saved: an outside change since is never mistaken for the author's
	const sandbox = new SandboxModel(sample, values, real);
	loadCodexTypesIntoRegistry(sample.project); // one registry for the page: the real project's is put back on leaving

	const left = el("nav", { class: "sf-left", dataset: { face: "storytelling" }, attrs: { "aria-label": `Storytelling (a sample: ${SPECIMEN_NOVEL})` } });
	const faceHost = el("div", { class: "sf-left-body" });
	left.append(faceHost);
	const editorHost = el("div", { class: "sf-editor" });
	const centre = el("section", { class: "sf-slot sf-slot--centre", attrs: { "aria-label": "Workspace (a sample chapter)" } }, el("div", { class: "sf-editor-pane" }, editorHost));
	const lengthBar = el("div", {});
	// The right panel: an open Codex entry above, where the app shows it, and the page's own card below.
	const noteHost = el("div", { class: "sf-fp-note", attrs: { "aria-label": "Codex entry (a sample)", role: "region" } });
	const noteCard = el("div", { class: "sf-fp-card sf-fp-notecard" }, noteHost);
	noteCard.hidden = true;
	const card = el("div", { class: "sf-fp-card sf-fp-controlscard" });
	const lore = el("aside", { class: "sf-slot sf-slot--lore", attrs: { "aria-label": "Context" } }, el("div", { class: "sf-fp-stack" }, noteCard, card), el("div", { class: "sf-context-row" }));
	const gap = (): HTMLElement => el("div", { class: "sf-fp-gap" }); // the panels' dividers, which don't move here: widths are in Settings
	const layer = el("div", { class: "sf-stage sf-fp-layer", dataset: { page: "fonts" } },
		el("h1", { class: "sf-visually-hidden", text: "Fonts" }),
		el("div", { class: "sf-titlebar", attrs: { "data-tauri-drag-region": "" } }),
		el("div", { class: "sf-frame" }, left, gap(), el("div", { class: "sf-centre-wrap" }, centre, lengthBar), gap(), lore),
	);
	const widths = (): void => {
		const shown = sandbox.displayWidths();
		left.style.width = `${shown.left}px`;
		lore.style.width = `${Math.max(288, shown.lore)}px`; // the context panel's own minimum
	};
	sandbox.copyWidthsFrom(real);
	widths();
	window.addEventListener("resize", widths);

	const repaint = (): void => {
		applyAppearance(values);
		sandbox.touch("settings", "codex", "stats");
	};
	let saving = false;
	const save = async (): Promise<boolean> => {
		if (saving) return false;
		saving = true;
		try {
			for (const key of changedKeys(values, saved)) {
				real.reportReplaced(await setSetting(running.opened.project, running.settings, key, values[key] as never), values[key]);
				(saved as unknown as Record<string, unknown>)[key] = values[key];
			}
			real.notices.notify({ kind: "success", text: "Saved your fonts and formatting colours.", key: "fonts-save", ms: 5000 });
			return true;
		} catch (e) {
			real.notices.notify({ kind: "error", text: `Could not save your fonts and formatting colours: ${(e as Error)?.message ?? String(e)}`, key: "fonts-save" });
			return false;
		} finally {
			saving = false;
			real.touch("settings");
		}
	};
	const controls = buildControls(values, {
		saveBlocked: () => (running.readOnlyReason ? "this project is read-only" : running.settings.readOnly || running.settings.frozen ? "this project’s settings can’t be changed" : null),
		save: () => void save().then((ok) => ok && leaveFontsPageNow(real)),
		reset: () => {
			for (const key of RESET_KEYS) (values as unknown as Record<string, unknown>)[key] = DEFAULT_PROJECT_SETTINGS[key];
			controls.refresh();
			repaint();
		},
		close: () => requestLeave(real),
		changed: repaint,
	});
	card.append(controls.element);

	// ---- the sample Codex entry: its text, read-only, as its editor would draw it
	let notePath: string | null = null;
	let note: MountedEditor | null = null;
	const drawNote = (): void => {
		const path = sandbox.notePath;
		noteCard.hidden = !path;
		if (path === notePath) return;
		notePath = path;
		note?.destroy();
		note = null;
		fill(noteHost);
		if (!path) return;
		void sample.project.readText(sample.project.entry(path)?.path ?? path).then((text) => {
			if (notePath !== path || !layer.isConnected) return;
			const editor = el("div", { class: "sf-editor" });
			fill(noteHost, el("div", { class: "sf-editor-pane" }, editor));
			note = mountReadOnlyEditor(editor, text.replace(/^---[\s\S]*?---\n/, ""));
		});
	};

	// ---- show: the real window stays mounted underneath, hidden and inert
	stage.hidden = true;
	stage.inert = true;
	stage.parentElement.insertBefore(layer, stage);
	const specimen = mountSpecimenEditor(editorHost, specimenText(), { typing: () => sandbox.typingOptions(), links: sandbox.codexLinksFor(sample.project.entry("Codex/Hereward.md")?.path ?? "Codex/Hereward.md", false) });
	const releaseWriting = claimWriting(specimen.view); // the special characters go into the sample chapter and nowhere else
	const disposers = [mountStorytellingFace(faceHost, sandbox), mountChapterLengthBar(lengthBar, sandbox), sandbox.subscribe("nav", drawNote), real.subscribe("settings", controls.refresh)];
	current = {
		layer,
		specimen,
		dirty: () => changedKeys(values, saved).length > 0,
		save,
		dispose() {
			window.removeEventListener("resize", widths);
			for (const off of disposers) off();
			controls.dispose();
			releaseWriting();
			note?.destroy();
			specimen.destroy();
			layer.remove();
			forgetCovers(sandbox);
			loadCodexTypesIntoRegistry(running.opened.project);
			stage.hidden = false;
			stage.inert = false;
		},
	};
	repaint();
	real.touch("nav"); // the menus: what acts on the window underneath is off
	layer.querySelector<HTMLElement>(".sf-fp-body select")?.focus({ preventScroll: true });
}
