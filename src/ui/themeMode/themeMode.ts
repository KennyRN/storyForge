import { setSetting, type ProjectSettings } from "../../app/settings";
import { loadCodexTypesIntoRegistry } from "../../core/tagRegistry";
import { applyAppearance } from "../appearance";
import { mountSpecimenEditor, mountReadOnlyEditor, openFind, openFindReplace, undo, redo, type MountedEditor } from "../editor/editor";
import { claimWriting } from "../editor/lastWriting";
import { mountCharactersButton } from "../context/charactersButton";
import { mountChapterLengthBar } from "../faces/chapterLengthBar";
import { mountStorytellingFace } from "../faces/storytelling";
import { openDialog } from "../kit/dialog";
import { button } from "../kit/button";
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
import { ALL_KEYS, copyThemeText } from "./typeRows";
import { mountPaletteMaker, type PaletteMaker } from "../screens/paletteMaker";
import { BUILTIN_PALETTE, BUILTIN_PALETTE_NAME, type Palette } from "../../core/palette";
import { FileConflictError, NameProblemError } from "../../app/themeLibrary";
import { DEFAULT_PROJECT_SETTINGS } from "../../app/settings";
import { DEFAULT_COLOURS, DEFAULT_LINKS } from "../theme/themeModeDefaults";
import { builtinTheme, chosenTheme, loadThemeFile, paintColours, type LoadedTheme } from "../themeRuntime";
import { REGIONS, type Region } from "./regions";
import { paletteIcon } from "../kit/paletteIcon";
import { attachTooltip } from "../kit/tooltip";
import { SQUARE_ROUNDED_PATH } from "../kit/squareRounded";
import { REGION_LABELS } from "./regions";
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
	maker: PaletteMaker | null;
	/** Saves the theme and the panel widths; true when it went through. */
	save(): Promise<boolean>;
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
	model.touch("nav", "settings"); // the settings touch draws the chosen theme (or the plain look) again
}

function requestLeave(model: AppModel): void {
	const open = current;
	if (!open) return;
	if (open.maker?.dirty()) return open.maker.requestClose(() => requestLeave(model));
	if (!open.state.dirty) return leaveThemeModeNow(model);
	openDialog({
		title: "Leave the theme mode?",
		key: "theme-leave",
		body: el("p", { text: "This theme has changes that you haven’t saved or copied: fonts, sizes, panel widths or colours." }),
		buttons: [
			{ label: "Keep editing", kind: "primary" },
			{ label: "Discard", onClick: () => leaveThemeModeNow(model) },
			{ label: "Save", onClick: async () => ((await open.save()) ? leaveThemeModeNow(model) : false) },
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
	const startTheme = chosenTheme(real.themeLib, running.settings.values.theme, running.settings.values);
	const values = structuredClone(startTheme ? startTheme.settings : running.settings.values) as ProjectSettings;
	const sandbox = new SandboxModel(sample, values, real);
	loadCodexTypesIntoRegistry(sample.project); // the Codex types are one registry for the page: the real project's is put back on leaving
	sandbox.copyWidthsFrom(real);
	const state = new SandboxState(values, SandboxState.measure());
	if (startTheme) adopt(state, startTheme);
	else if (looksCustomised(values, state.colours)) {
		// A project with no theme whose old colour and type keys aren't the defaults starts as an unsaved "(modified)" holding them; nothing is written until Save.
		state.builtin = false;
		state.name = `${BUILTIN_PALETTE_NAME} (modified)`;
	}
	if (!startTheme) linkMatchingDefaults(state); // a region still drawn as the built-in palette's colour is linked to it; any other stays "not from the palette"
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
	const ensureModified = (): void => {
		// Changing the built-in theme makes it the author's own, unsaved: saving creates "Forge Temper (modified)" (the built-in is never overwritten).
		if (state.builtin) {
			state.builtin = false;
			state.name = `${BUILTIN_PALETTE_NAME} (modified)`;
			controls?.refresh();
		}
	};
	const repaint = (what: "type" | "colour"): void => {
		ensureModified();
		if (what === "type") state.paintType();
		else state.paint();
		sandbox.touch("settings", "codex", "stats");
		controls?.refreshApply();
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
	const themeText = (): string => copyThemeText(state.name, state.colours, state.settings, REGIONS, { palette: state.palette.name, links: state.links });
	/** Where a theme file is named in `project.md`: its path inside the backstage folder. */
	const storedName = (path: string): string => path.replace(/^_backstage\/storyforge\//, "");

	/** Save (Brief 26): the theme file (colours, links, type), the chosen-theme key, and the panel widths to this computer. */
	const save = async (): Promise<boolean> => {
		const lib = real.themeLib;
		if (!lib) return false;
		try {
			const widthsChanged = sandbox.widthsKey() !== keyOf(real);
			let stored: string;
			let what: string;
			if (state.builtin && !state.themeDirty) {
				// The built-in itself: choosing it writes only the key (decision 198); nothing else is created.
				stored = BUILTIN_PALETTE_NAME;
				what = `“${BUILTIN_PALETTE_NAME}”`;
			} else {
				const text = themeText();
				const path = await lib.saveTheme(state.name, text, state.file);
				stored = storedName(path);
				state.file = lib.themes.find((t) => t.path === path) ?? null;
				what = `the theme “${state.name}”`;
			}
			real.reportReplaced(await setSetting(running.opened.project, running.settings, "theme", stored as never), stored);
			const widthCount = widthsChanged ? applyWidths() : 0;
			state.markClean();
			real.touch("settings");
			controls.refresh();
			real.notices.notify({ kind: "success", text: `Saved ${what}${widthCount ? ` and ${widthCount} panel ${widthCount === 1 ? "width" : "widths"}` : ""}.`, key: "theme-save", ms: 5000 });
			return true;
		} catch (e) {
			const text = e instanceof FileConflictError ? "Could not save the theme: its file changed outside storyForge, so nothing was written. Choose it again from the list to reload it." : e instanceof NameProblemError ? `Could not save the theme: ${e.message}. A theme is never overwritten by another with the same name; choose that one from the list to change it.` : `Could not save the theme: ${(e as Error)?.message ?? String(e)}`;
			real.notices.notify({ kind: "error", text, key: "theme-save" });
			return false;
		}
	};
	const copy = async (): Promise<void> => {
		const text = themeText();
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
			controls.refreshApply();
			real.notices.notify({ kind: "success", text: "Theme copied.", key: "theme-copy", ms: 3000 });
		} else real.notices.notify({ kind: "error", text: "Could not copy the theme to the clipboard.", key: "theme-copy" });
	};

	// ---- the selector: built-in, this project's themes, palettes that have no theme yet
	const currentValue = (): string => (state.file ? `file:${state.file.path}` : state.builtin ? "builtin" : `new:${state.name}`);
	const themeChoices = (): { value: string; label: string; group: string }[] => {
		const lib = real.themeLib;
		const out: { value: string; label: string; group: string }[] = [{ value: "builtin", label: BUILTIN_PALETTE_NAME, group: "Built in" }];
		for (const t of lib?.themes ?? []) out.push({ value: `file:${t.path}`, label: t.name, group: "This project" });
		const cur = currentValue();
		if (cur.startsWith("new:")) out.push({ value: cur, label: `${state.name} (unsaved)`, group: "Unsaved" });
		for (const pf of lib?.palettes ?? []) if (!lib?.themeNamed(pf.palette.name) && cur !== `new:${pf.palette.name}`) out.push({ value: `new:${pf.palette.name}`, label: pf.palette.name, group: "New theme from a palette" });
		return out;
	};
	const switchTo = (value: string): void => {
		const lib = real.themeLib;
		if (value === "builtin") adopt(state, builtinTheme(running.settings.values)); // the plain built-in, chosen here, is its own colours throughout
		else if (value.startsWith("file:")) {
			const file = lib?.themes.find((t) => t.path === value.slice(5));
			if (!file) return;
			adopt(state, loadThemeFile(file, lib, running.settings.values));
		} else if (value.startsWith("new:")) {
			const name = value.slice(4);
			const pal = lib?.paletteNamed(name)?.palette;
			if (!pal || state.name === name) return;
			// A new theme takes its palette's name and starts from the colours on show, unlinked.
			state.name = name;
			state.palette = pal;
			state.links = {};
			state.fallback = {};
			state.file = null;
			state.builtin = false;
			repaintAll();
			controls.refresh();
			return;
		}
		state.markClean();
		repaintAll();
		controls.refresh();
		notifyMissing();
	};
	const repaintAll = (): void => {
		state.paintType();
		state.paint();
		sandbox.touch("settings", "codex", "stats");
		controls?.refreshApply();
	};
	const chooseTheme = (value: string): void => {
		if (value === currentValue()) return;
		if (!state.dirty) return switchTo(value);
		openDialog({
			title: "Save this theme before changing?",
			key: "theme-switch",
			body: el("p", { text: `“${state.name}” has changes that you haven’t saved or copied.` }),
			buttons: [
				{ label: "Keep editing", kind: "primary" },
				{ label: "Discard", onClick: () => switchTo(value) },
				{ label: "Save", onClick: async () => ((await save()) ? switchTo(value) : false) },
			],
		});
	};
	const notifyMissing = (): void => {
		const gone = REGIONS.filter((r) => state.missing(r.id));
		if (gone.length) real.notices.notify({ kind: "warning", text: `${gone.length} ${gone.length === 1 ? "colour is" : "colours are"} linked to a name that is no longer in the palette “${state.palette.name}”. The stored ${gone.length === 1 ? "colour is" : "colours are"} used.`, key: "theme-missing" });
	};

	// ---- the palette picker on a region's chip
	let picker: HTMLElement | null = null;
	const closePicker = (): void => {
		picker?.remove();
		picker = null;
		document.removeEventListener("pointerdown", outside, true);
		document.removeEventListener("keydown", pickerKeys, true);
	};
	const outside = (e: Event): void => void (picker && !picker.contains(e.target as Node) && closePicker());
	const pickerKeys = (e: KeyboardEvent): void => {
		if (e.key === "Escape") {
			e.stopPropagation();
			closePicker();
		}
	};
	const pickColour = (regionId: string, anchor: HTMLElement): void => {
		closePicker();
		const swatch = (hex: string): SVGElement => {
			const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
			svg.setAttribute("viewBox", "0 0 24 24");
			svg.setAttribute("aria-hidden", "true");
			svg.classList.add("sf-tm-swatch");
			const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
			path.setAttribute("d", SQUARE_ROUNDED_PATH);
			path.style.fill = `#${hex}`;
			svg.append(path);
			return svg;
		};
		const list = el("div", { class: "sf-tm-picker", attrs: { role: "listbox", "aria-label": `Palette colours for ${REGION_LABELS[regionId]}` } });
		if (!state.palette.colours.length) list.append(el("p", { class: "sf-muted sf-tm-picker-empty", text: `The palette “${state.palette.name}” has no colours yet.` }));
		const forNotice = (DEFAULT_LINKS[regionId] ?? "").startsWith("notification-"); // the notification colours are for notices and alerts only
		for (const c of state.palette.colours.filter((x) => forNotice || !x.name.startsWith("notification-"))) {
			const row = el("button", { class: `sf-tm-pick${state.links[regionId] === c.name ? " is-selected" : ""}`, attrs: { type: "button", role: "option", "aria-selected": String(state.links[regionId] === c.name), "aria-label": c.name, ...(c.description ? { title: c.description } : {}) } }, swatch(c.hex), el("span", { class: "sf-tm-pick-name", text: c.name }), ...(c.description ? [el("span", { class: "sf-tm-pick-desc", text: c.description })] : []));
			row.addEventListener("click", () => {
				closePicker();
				ensureModified();
				state.link(regionId, c.name);
				state.paintRegion(REGIONS.find((r) => r.id === regionId)!);
				sandbox.touch("settings", "codex", "stats");
				controls.refresh();
			});
			list.append(row);
		}
		document.body.append(list);
		const box = anchor.getBoundingClientRect();
		const h = Math.min(list.offsetHeight, window.innerHeight - 24);
		list.style.maxHeight = `${h}px`;
		const top = box.bottom + 6 + h > window.innerHeight - 12 ? Math.max(12, box.top - 6 - h) : box.bottom + 6;
		list.style.top = `${top}px`;
		list.style.left = `${Math.max(12, Math.min(box.left, window.innerWidth - list.offsetWidth - 12))}px`;
		picker = list;
		(list.querySelector<HTMLElement>(".is-selected") ?? list.querySelector<HTMLElement>(".sf-tm-pick"))?.focus();
		document.addEventListener("pointerdown", outside, true);
		document.addEventListener("keydown", pickerKeys, true);
	};

	const controls = buildControls(state, {
		saveBlocked: () => (running.readOnlyReason ? "this project is read-only" : running.settings.readOnly || running.settings.frozen ? "this project’s settings can’t be changed" : null),
		save: () => void save(),
		copy: () => void copy(),
		close: () => requestLeave(real),
		changed: repaint,
		tab: (id: TabId) => (id === "notices" ? showSamples() : hideSamples()),
		widths: () => widthsSettings(sandbox, { compact: true }),
		themeChoices,
		chosenTheme: currentValue,
		chooseTheme,
		pickColour,
	});
	let maker: PaletteMaker | null = null;
	const redrawStack = (): void => {
		const path = sandbox.notePath;
		note?.destroy();
		note = null;
		const controlsCard = el("div", { class: "sf-tm-card sf-tm-controlscard" }, maker ? maker.element : controls.element);
		if (!path) return fill(stack, controlsCard);
		fill(noteHost);
		sample.project.readText(path).then((text) => {
			if (sandbox.notePath !== path) return;
			const pane = el("div", { class: "sf-editor-pane" });
			const host = el("div", { class: "sf-editor" });
			pane.append(host);
			fill(noteHost, pane);
			note = mountReadOnlyEditor(host, text.replace(/^---[\s\S]*?---\n/, ""));
		});
		fill(stack, el("div", { class: "sf-tm-card sf-tm-notecard" }, noteHost), controlsCard);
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

	// ---- the palette maker: a tool button beside the special-characters button (the theme mode only); it takes the controls card's place while open.
	const livePalette = (draft: Palette | null): void => {
		// The specimen follows the palette as it is edited: linked regions take the new colours at once. Only the theme's own palette matters.
		if (!draft || draft.name.toLowerCase() !== state.palette.name.toLowerCase()) return;
		if (JSON.stringify(draft.colours) === JSON.stringify(state.palette.colours)) return;
		state.repalette({ name: state.palette.name, colours: draft.colours });
		state.paint();
		sandbox.touch("settings", "codex", "stats");
		controls.refresh();
	};
	// A palette or theme file changed outside the app (the project's folders are re-read by the app): the specimen follows the theme's own palette live.
	const offLibrary = real.subscribe(["settings"], () => {
		const named = real.themeLib?.paletteNamed(state.palette.name);
		if (named && (!state.builtin || state.palette.name !== BUILTIN_PALETTE_NAME)) livePalette(named.palette);
	});
	const showMaker = (): void => {
		if (maker) return;
		maker = mountPaletteMaker({
			lib: () => real.themeLib,
			notify: (n) => real.notices.notify(n),
			writeBlocked: () => (running.readOnlyReason ? "this project is read-only" : null),
			onLive: livePalette,
			onFilesChanged: () => {
				const named = real.themeLib?.paletteNamed(state.palette.name);
				if (named && !state.builtin || named && state.palette.name !== BUILTIN_PALETTE_NAME) livePalette(named.palette);
				controls.refresh();
			},
			initial: state.palette.name,
			onClose: () => hideMaker(),
		});
		redrawStack();
	};
	const hideMaker = (): void => {
		if (!maker) return;
		const m = maker;
		maker = null;
		m.dispose();
		redrawStack();
		controls.refresh();
	};
	const makerButton = button({ iconElement: paletteIcon("20px"), kind: "quiet", tooltip: "Palettes: make and edit colour palettes", name: "Palette maker", onClick: () => (maker ? maker.requestClose(hideMaker) : showMaker()) });
	makerButton.classList.add("sf-tm-makerbutton");
	lore.querySelector<HTMLElement>(".sf-context-row")!.append(makerButton);
	notifyMissing();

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
		get maker() {
			return maker;
		},
		save,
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
			makerButton.remove();
			closePicker();
			offLibrary();
			maker?.dispose();
			maker = null;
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

/** A loaded theme becomes the sandbox's state (same settings object, so the sandbox model keeps reading it). */
function adopt(state: SandboxState, t: LoadedTheme): void {
	for (const k of ALL_KEYS) (state.settings as unknown as Record<string, unknown>)[k] = structuredClone((t.settings as unknown as Record<string, unknown>)[k]);
	// What the theme says nothing about is drawn by the project's settings (`themeRuntime.ts`): its colour is read from the page as they draw it, so the theme mode
	// opens on what the app shows, and Save writes the full set.
	paintColours(t.colours);
	const drawn = SandboxState.measure();
	state.colours = { ...drawn, ...t.colours };
	state.links = { ...t.links };
	state.fallback = { ...t.fallback };
	state.palette = t.palette;
	state.file = t.file;
	state.builtin = t.builtin;
	state.name = t.name;
	const unsaid = REGIONS.filter((r) => !t.colours[r.id]);
	linkMatching(state, unsaid);
	if (t.builtin && (ALL_KEYS.some((k) => JSON.stringify(state.settings[k]) !== JSON.stringify(DEFAULT_PROJECT_SETTINGS[k])) || unsaid.some((r) => state.colours[r.id] !== DEFAULT_COLOURS[r.id]))) {
		// The built-in chosen under its old name, over settings that aren't its own: what is on screen is the author's version of it.
		state.builtin = false;
		state.name = `${BUILTIN_PALETTE_NAME} (modified)`;
	}
}

/** Links each of these regions to the palette colour it is drawn as: the built-in link where that fits, else the first palette colour of that hex. The notification colours are for notices and alerts, so they are matched only through a built-in link. */
function linkMatching(state: SandboxState, regions: readonly Region[]): void {
	for (const { id } of regions) {
		const same = state.palette.colours.filter((c) => c.hex === state.colours[id]);
		const found = same.find((c) => c.name === DEFAULT_LINKS[id]) ?? same.find((c) => !c.name.startsWith("notification-"));
		if (found) state.link(id, found.name);
	}
}

/** Whether a project's old colour and type keys differ from Forge Temper's. */
function looksCustomised(settings: ProjectSettings, colours: Readonly<Record<string, string>>): boolean {
	if (ALL_KEYS.some((k) => JSON.stringify(settings[k]) !== JSON.stringify(DEFAULT_PROJECT_SETTINGS[k]))) return true;
	return REGIONS.some((r) => (colours[r.id] ?? "") !== DEFAULT_COLOURS[r.id]);
}

/** The built-in links, kept only where the region's colour is still the built-in palette's (an old setting that changed it leaves it unlinked). */
function linkMatchingDefaults(state: SandboxState): void {
	for (const [id, name] of Object.entries(DEFAULT_LINKS)) {
		const hex = state.palette.colours.find((c) => c.name === name)?.hex;
		if (hex && state.colours[id] === hex) {
			state.links[id] = name;
			state.fallback[id] = hex;
		}
	}
}
