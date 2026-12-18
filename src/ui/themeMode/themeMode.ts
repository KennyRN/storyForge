import { setSetting, type ProjectSettings } from "../../app/settings";
import { loadCodexTypesIntoRegistry } from "../../core/tagRegistry";
import { applyAppearance } from "../appearance";
import { mountSpecimenEditor, mountReadOnlyEditor, openFind, openFindReplace, undo, redo, type MountedEditor } from "../editor/editor";
import { claimWriting } from "../editor/lastWriting";
import { mountCharactersButton } from "../context/charactersButton";
import { mountChapterLengthBar } from "../faces/chapterLengthBar";
import { mountStorytellingFace } from "../faces/storytelling";
import { openDialog } from "../kit/dialog";
import { el, fill } from "../kit/dom";
import type { AppModel } from "../model";
import { buildControls, SAMPLE_NOTICE_KINDS, type TabId } from "./controls";
import { Transaction } from "@codemirror/state";
import { readOnlyBanner } from "../editor/saveNotices";
import { noticeIcon } from "../kit/noticeIcons";
import { splitter } from "../shell";
import { widthsSettings } from "../screens/widthsSettings";
import { WIDTH_VIEWS } from "../model";
import { SAMPLE_BANNERS, SAMPLE_PAGE_BODY } from "./specimen/samplePage";
import { SandboxModel } from "./sandboxModel";
import { SandboxState } from "./sandboxState";
import { buildSampleProject, SPECIMEN_NOVEL, SPECIMEN_SERIES } from "./sampleProject";
import { SPECIMEN_CHAPTER_BODY } from "./specimen/prose";
import { ALL_KEYS, changedKeys, copyThemeText } from "./typeRows";
import { settingName } from "../screens/settingNames";

/**
 * The theme mode (Brief 25, decisions 182 to 188): the storytelling side's layout over a sample project, with the controls in the right panel.
 * A sandbox: it writes nothing into the project except Apply's font and size keys, through the settings route. The real window stays mounted
 * underneath, hidden and inert, so leaving finds it as it was. The mode never feeds the session recorder and entering or leaving it does not
 * end a session (decision 183).
 */
interface Open {
	sandbox: SandboxModel;
	state: SandboxState;
	layer: HTMLElement;
	stage: HTMLElement;
	specimen: MountedEditor | null;
	dispose(): void;
}
let current: Open | null = null;
let entering = false;

export const isThemeModeOpen = (): boolean => current !== null;

/** View ▸ Theme Mode. */
export async function toggleThemeMode(model: AppModel): Promise<void> {
	if (current) return void requestLeave(model);
	if (entering || !model.running) return;
	entering = true;
	try {
		await enter(model);
	} finally {
		entering = false;
	}
}

/** Edit ▸ Undo and Redo reach the specimen while the mode is open. */
export function themeModeUndoRedo(id: "undo" | "redo"): boolean {
	const view = current?.specimen?.view;
	if (!view || !current?.layer.contains(document.activeElement)) return false;
	return (id === "undo" ? undo : redo)(view);
}

/** Find and Find and Replace in the specimen while the mode is open. */
export function themeModeFind(replace: boolean): boolean {
	const view = current?.specimen?.view;
	if (!view) return false;
	view.focus();
	(replace ? openFindReplace : openFind)(view);
	return true;
}

/** Leaves at once, whatever the sandbox holds (a project closing under it, a test). */
export function leaveThemeModeNow(model: AppModel): void {
	if (!current) return;
	current.dispose();
	current = null;
	model.touch("nav");
}

function requestLeave(model: AppModel): void {
	const open = current;
	if (!open) return;
	if (!open.state.dirty) return leaveThemeModeNow(model);
	openDialog({
		title: "Leave the theme mode?",
		key: "theme-leave",
		body: el("p", { text: "Fonts, sizes, panel widths and colours that you haven’t applied or copied will be lost." }),
		buttons: [
			{ label: "Keep editing", kind: "primary" },
			{ label: "Leave", onClick: () => leaveThemeModeNow(model) },
		],
	});
}

const keyOf = (m: AppModel): string => JSON.stringify([m.nav.viewWidths, m.nav.widthUnit, m.nav.widthsLinked, m.nav.linkedViews]);

async function enter(real: AppModel): Promise<void> {
	const running = real.running;
	if (!running) return;
	const stage = document.querySelector<HTMLElement>(".sf-stage");
	if (!stage || !stage.parentElement) return;
	const sample = await buildSampleProject();
	// The sandbox's working copy of the project's settings: what the components read, live.
	const values = structuredClone(running.settings.values) as ProjectSettings;
	const sandbox = new SandboxModel(sample, values, real);
	loadCodexTypesIntoRegistry(sample.project); // the Codex types are one registry for the page: the real project's is put back on leaving
	sandbox.copyWidthsFrom(real);
	const state = new SandboxState(values, SandboxState.measure());
	state.extra = () => sandbox.widthsKey(); // a changed width counts as a change for the leaving dialog
	state.markClean();
	let specimen: MountedEditor | null = null;
	let note: MountedEditor | null = null;

	// ---- the layer: the storytelling side's own frame
	const left = el("nav", { class: "sf-left", attrs: { "aria-label": `Storytelling (a sample: ${SPECIMEN_NOVEL})`, "data-face": "storytelling" } });
	const faceHost = el("div", { class: "sf-left-body" });
	fill(left, faceHost);
	const centre = el("section", { class: "sf-slot sf-slot--centre", attrs: { "aria-label": "Workspace (a sample chapter)" } });
	const lengthBar = el("div", {});
	const centreWrap = el("div", { class: "sf-centre-wrap" }, centre, lengthBar);
	const noteHost = el("div", { class: "sf-tm-note", attrs: { "aria-label": "Codex entry (a sample)", role: "region" } });
	const stack = el("div", { class: "sf-tm-stack" });
	const lore = el("aside", { class: "sf-slot sf-slot--lore sf-tm-lore", attrs: { "aria-label": "Context" } }, stack, el("div", { class: "sf-context-row" }));
	const leftBar = splitter("Resize the left panel (a sample)", "left", () => sandbox.displayWidths().left, (w) => (sandbox.setPanelWidthPx("left", w), widths(), controls.refreshWidths()));
	const loreBar = splitter("Resize the context panel (a sample)", "right", () => Math.max(288, sandbox.displayWidths().lore), (w) => (sandbox.setPanelWidthPx("lore", w), widths(), controls.refreshWidths()));
	const layer = el("div", { class: "sf-stage sf-tm-layer", attrs: { "data-theme-mode": "open" } }, el("h1", { class: "sf-visually-hidden", text: `Theme mode: ${SPECIMEN_SERIES}` }), el("div", { class: "sf-titlebar", attrs: { "data-tauri-drag-region": "" } }), el("div", { class: "sf-frame" }, left, leftBar, centreWrap, loreBar, lore));

	const widths = (): void => {
		const shown = sandbox.displayWidths();
		left.style.width = `${shown.left}px`;
		lore.style.width = `${Math.max(288, shown.lore)}px`; // the context panel's own minimum
	};
	widths();
	window.addEventListener("resize", widths);

	// ---- the controls, and what they do
	const repaint = (what: "type" | "colour"): void => {
		if (what === "type") state.paintType();
		else state.paint();
		sandbox.touch("settings", "codex", "stats");
	};
	/** The sandbox's panel widths, written to this computer through the model's own routes (the machine settings), only the ones that changed. Returns how many. */
	const applyWidths = (): number => {
		let count = 0;
		const sb = sandbox.nav;
		if (real.nav.widthUnit !== sb.widthUnit) {
			real.setWidthUnit(sb.widthUnit);
			count++;
		}
		for (const view of WIDTH_VIEWS) {
			const want = sandbox.panelWidths(view);
			if (real.panelWidths(view).linked !== want.linked) {
				real.setWidthsLinked(want.linked, view);
				count++;
			}
			const now = real.panelWidths(view);
			if (now.story !== want.story) count += real.commitTypedWidth(view, want.linked ? "shared" : "left", want.story).ok ? 1 : 0;
			if (!want.linked && now.lore !== want.lore) count += real.commitTypedWidth(view, "lore", want.lore).ok ? 1 : 0;
		}
		return count;
	};
	const apply = async (): Promise<void> => {
		const keys = changedKeys(state.settings, running.settings.values);
		const widthsChanged = sandbox.widthsKey() !== keyOf(real);
		if (!keys.length && !widthsChanged) return void real.notices.notify({ kind: "information", text: "Nothing to apply: the project already has these fonts, sizes and widths.", key: "theme-apply", ms: 4000 });
		try {
			for (const key of keys) {
				const value = state.settings[key];
				real.reportReplaced(await setSetting(running.opened.project, running.settings, key as never, value as never), value);
			}
			const widthCount = widthsChanged ? applyWidths() : 0;
			state.markClean();
			real.touch("settings");
			const what = [keys.length ? `${keys.length} ${keys.length === 1 ? "font or size" : "fonts and sizes"}` : "", widthCount ? `${widthCount} panel ${widthCount === 1 ? "width" : "widths"}` : ""].filter(Boolean).join(" and ");
			real.notices.notify({ kind: "success", text: `Applied ${what || "nothing"}.`, key: "theme-apply", ms: 5000 });
		} catch (e) {
			real.notices.notify({ kind: "error", text: `Could not apply: ${(e as Error)?.message ?? String(e)}`, key: "theme-apply" });
		}
	};
	const copy = async (): Promise<void> => {
		const text = copyThemeText(state.name, state.colours, state.settings);
		let ok = false;
		try {
			await navigator.clipboard.writeText(text);
			ok = true;
		} catch {
			try {
				const t = el("textarea", { attrs: { "aria-hidden": "true", tabindex: "-1" } });
				t.value = text;
				t.style.cssText = "position:fixed;opacity:0;pointer-events:none";
				document.body.append(t);
				t.select();
				ok = document.execCommand("copy");
				t.remove();
			} catch {
				ok = false;
			}
		}
		if (ok) {
			state.markClean();
			real.notices.notify({ kind: "success", text: "Theme copied.", key: "theme-copy", ms: 3000 });
		} else real.notices.notify({ kind: "error", text: "Could not copy the theme to the clipboard.", key: "theme-copy" });
	};
	const controls = buildControls(state, {
		applyBlocked: () => (running.readOnlyReason ? "this project is read-only" : running.settings.readOnly || running.settings.frozen ? "this project’s settings can’t be changed" : null),
		apply: () => void apply(),
		copy: () => void copy(),
		close: () => requestLeave(real),
		changed: repaint,
		tab: (id: TabId) => (id === "notices" ? showSamples() : hideSamples()),
		widths: () => widthsSettings(sandbox, { notShown: (view) => view !== "storytelling" }),
	});
	const redrawStack = (): void => {
		const path = sandbox.notePath;
		note?.destroy();
		note = null;
		if (!path) return fill(stack, el("div", { class: "sf-tm-card sf-tm-controlscard" }, controls.element));
		fill(noteHost);
		sample.project.readText(path).then((text) => {
			if (sandbox.notePath !== path) return;
			const pane = el("div", { class: "sf-editor-pane" });
			const host = el("div", { class: "sf-editor" });
			pane.append(host);
			fill(noteHost, pane);
			note = mountReadOnlyEditor(host, text.replace(/^---[\s\S]*?---\n/, ""));
		});
		fill(stack, el("div", { class: "sf-tm-card sf-tm-notecard" }, noteHost), el("div", { class: "sf-tm-card sf-tm-controlscard" }, controls.element));
	};
	const offNav = sandbox.subscribe("nav", redrawStack);
	const offWidths = sandbox.subscribe("nav", () => (widths(), controls.refreshWidths()));
	redrawStack();

	// ---- mount the faces and the specimen's editor
	const disposeFace = mountStorytellingFace(faceHost, sandbox);
	const offLength = mountChapterLengthBar(lengthBar, sandbox);
	const pane = el("div", { class: "sf-editor-pane" });
	const editorHost = el("div", { class: "sf-editor" });
	pane.append(editorHost);
	fill(centre, pane);
	specimen = mountSpecimenEditor(editorHost, SPECIMEN_CHAPTER_BODY, { typing: () => sandbox.typingOptions(), links: sandbox.codexLinksFor(sample.project.entry(`Codex/Hereward.md`)?.path ?? "Codex/Hereward.md", false) });

	// ---- the notices tab's samples (decision 194): shown while the tab is open, with no button; the chapter and the samples are put back on leaving the tab.
	let samplesUp: { doc: string; selection: { anchor: number; head: number }; banners: HTMLElement } | null = null;
	const showSamples = (): void => {
		if (samplesUp || !specimen) return;
		const view = specimen.view;
		const sel = view.state.selection.main;
		const banners = el("div", { class: "sf-tm-banners", attrs: { role: "group", "aria-label": "Sample banners" } },
			...SAMPLE_BANNERS.map((b) => {
				const banner = readOnlyBanner(b.reason);
				return el("div", { class: `sf-editor-banner sf-editor-banner--${banner.kind}`, attrs: { role: "note" } }, noticeIcon(banner.kind, 16), el("span", { class: "sf-editor-banner-text", text: banner.text }));
			}),
		);
		editorHost.parentElement?.insertBefore(banners, editorHost);
		samplesUp = { doc: view.state.doc.toString(), selection: { anchor: sel.anchor, head: sel.head }, banners };
		view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: SAMPLE_PAGE_BODY }, annotations: Transaction.addToHistory.of(false), selection: { anchor: 0 } });
		const kinds = { error: "An error", warning: "A warning", information: "Some information", success: "A success" } as const;
		for (const kind of SAMPLE_NOTICE_KINDS) real.notices.notify({ kind, text: `Sample notice: ${kinds[kind]}, as it would look.`, key: `theme-sample-${kind}`, sticky: true });
	};
	const hideSamples = (): void => {
		for (const kind of SAMPLE_NOTICE_KINDS) real.notices.dismissKey(`theme-sample-${kind}`);
		if (!samplesUp) return;
		const { doc, selection, banners } = samplesUp;
		samplesUp = null;
		banners.remove();
		const view = specimen?.view;
		if (view) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: doc }, annotations: Transaction.addToHistory.of(false), selection: { anchor: Math.min(selection.anchor, doc.length), head: Math.min(selection.head, doc.length) } });
	};

	// The special-characters button, in the right panel's bottom row as on the storytelling side: it puts a character into the specimen's editor only.
	const releaseWriting = claimWriting(specimen.view);
	const offCharacters = mountCharactersButton(lore.querySelector<HTMLElement>(".sf-context-row")!, sandbox);

	// ---- show: the real window stays mounted underneath, hidden and inert
	stage.hidden = true;
	stage.inert = true;
	stage.parentElement.insertBefore(layer, stage);
	state.paint();
	state.paintType();
	sandbox.touch("settings", "codex", "stats", "nav");

	const open: Open = {
		sandbox,
		state,
		layer,
		stage,
		get specimen() {
			return specimen;
		},
		dispose() {
			window.removeEventListener("resize", widths);
			offNav();
			offWidths();
			hideSamples();
			offLength();
			disposeFace();
			offCharacters();
			releaseWriting();
			note?.destroy();
			specimen?.destroy();
			specimen = null;
			layer.remove();
			// Leaving restores the app's own look exactly: every purpose the sandbox set comes off, and the real fonts and sizes are drawn again.
			state.unpaint();
			applyAppearance(running.settings.values);
			for (const kind of SAMPLE_NOTICE_KINDS) real.notices.dismissKey(`theme-sample-${kind}`);
			loadCodexTypesIntoRegistry(running.opened.project);
			stage.hidden = false;
			stage.inert = false;
		},
	};
	current = open;
	real.touch("nav");
}

export { ALL_KEYS };
