import { BUILTIN_PALETTE_NAME, isBuiltinName } from "../core/palette";
import { applyAppearance } from "./appearance";
import { installInputMode } from "./kit/inputMode";
import { installScrollIndicator } from "./kit/scrollIndicator";
import { AppController, type Host } from "../app/appLife";
import { mountNotices } from "./kit/notices";
import { undoRedoFocusedField } from "./commitOnClose";
import { el, fill } from "./kit/dom";
import { AppModel } from "./model";
import { renderStart } from "./screens/start";
import { maybeShowReconciliation } from "./screens/summary";
import { handleMenu, syncMenuState } from "./menu";
import { mountShell } from "./shell";
import { isThemeModeOpen, leaveThemeModeNow, themeModeUndoRedo } from "./themeMode/themeMode";
import { ThemeLibrary } from "../app/themeLibrary";
import { applyChosenTheme } from "./themeRuntime";

/** Builds the interface into `root` over a host (Tauri's, or the browser preview's). */
export async function startApp(host: Host, root: HTMLElement): Promise<AppModel> {
	installScrollIndicator();
	installInputMode();
	const controller = new AppController(host);
	const model = new AppModel(controller);
	const stage = el("div", { class: "sf-stage" });
	const notices = el("div");
	fill(root, stage, notices);
	mountNotices(notices, model.notices);

	// The Codex colour is a project preference: it recolours both lists at once, and with no project open it is the default.
	const applyCodexColour = (): void => void (document.documentElement.dataset.codexColour = model.running?.settings.values.codexColour ?? "text");
	const applyDataColour = (): void => void (document.documentElement.dataset.dataColour = model.running?.settings.values.dataColour ?? "aqua");
	// The text colours (Brief 17): each is a role name on the page, mapped to its purpose in theme/purposes.css; unknown ones draw the defaults.
	const applyTextColours = (): void => {
		const v = model.running?.settings.values;
		const d = document.documentElement.dataset;
		d.selectionColour = v?.selectionColour ?? "blue";
		d.chapterBarColour = v?.chapterBarColour ?? "steel";
		d.boldColour = v?.boldColour ?? "orange";
		d.italicColour = v?.italicColour ?? "orange";
		d.boldItalicColour = v?.boldItalicColour ?? "orange";
		d.smallHeadingColour = v?.smallHeadingColour ?? "text";
		d.libraryHeaderColour = v?.libraryHeaderColour ?? "text";
		d.placedColour = v?.placedColour ?? "green";
		d.unplacedColour = v?.unplacedColour ?? "green";
		d.dataLabelColour = v?.dataLabelColour ?? "muted";
		d.dataValueColour = v?.dataValueColour ?? "text";
		d.railColour = v?.railColour ?? "bg2"; // the default rail is the no-cover box's fill (theme/purposes.css)
	};
	// Whether the window is active, for the selection's neutral grey when it is not (theme/base.css).
	const markWindow = (): void => void (document.documentElement.dataset.window = document.hasFocus() ? "active" : "inactive");
	window.addEventListener("focus", markWindow);
	window.addEventListener("blur", markWindow);
	markWindow();
	const applyLook = (): void => {
		applyCodexColour(), applyDataColour(), applyTextColours(), applyAppearance(model.running?.settings.values);
		// The chosen theme (Brief 26) colours and sets the type of the whole app; the theme mode paints its own sandbox while it is open and puts this back on leaving.
		if (!isThemeModeOpen()) applyChosenTheme(model.themeLib, model.running?.settings.values);
	};
	// The project's palettes and themes: loaded once the project is open, re-read when the two folders change (an outside edit applies live). Reading never writes.
	let libProject: unknown = null;
	let syncing = false;
	const syncThemes = async (): Promise<boolean> => {
		if (syncing) return false;
		syncing = true;
		try {
			const project = model.running?.opened.project ?? null;
			if (!project) {
				libProject = null;
				if (model.themeLib) model.themeLib = null;
				return false;
			}
			if (project !== libProject || !model.themeLib) {
				libProject = project;
				const lib = new ThemeLibrary(project);
				await lib.load();
				model.themeLib = lib;
				model.touch("settings");
				return true;
			} else if (model.themeLib.changed()) {
				await model.themeLib.load();
				model.touch("settings");
				return true;
			}
			return false;
		} catch (e) {
			console.error("storyForge: palettes and themes could not be read", e);
			return false;
		} finally {
			syncing = false;
		}
	};
	/** Said once per change: palette rows that were skipped, and a chosen theme whose file can't be found. Neither writes anything. */
	const sayThemeProblems = (): void => {
		const lib = model.themeLib;
		const settings = model.running?.settings.values;
		if (!lib || !settings) return;
		for (const p of lib.palettes) {
			if (!p.skipped.length) continue;
			const first = p.skipped.slice(0, 2).join("; ");
			model.notices.notify({ kind: "warning", text: `${p.skipped.length} ${p.skipped.length === 1 ? "row" : "rows"} of the palette “${p.palette.name}” ${p.skipped.length === 1 ? "was" : "were"} skipped (${first}${p.skipped.length > 2 ? "; …" : ""}). The file is left as it is.`, key: `palette-skipped:${p.path}` });
		}
		if (settings.theme && !isBuiltinName(settings.theme) && !lib.findTheme(settings.theme)) model.notices.notify({ kind: "warning", text: `The theme “${settings.theme}” named in this project can’t be found, so ${BUILTIN_PALETTE_NAME} is drawn.`, key: "theme-notfound" });
	};
	model.subscribe(["settings", "project"], () => (applyLook(), void syncThemes().then((loaded) => loaded && sayThemeProblems())));
	applyLook();
	void syncThemes();

	let shown: unknown = undefined;
	let shell: { dispose(): void } | null = null;
	let offChapter: (() => void) | null = null;
	let offStart: (() => void) | null = null;
	const draw = (): void => {
		const running = model.running;
		// The controller touches every topic when it applies an outside change: only a different project (or none) redraws the stage.
		if (running === shown) return;
		shown = running;
		leaveThemeModeNow(model); // a project closing or changing under the theme mode ends it
		offStart?.();
		offStart = null;
		if (!running) {
			shell?.dispose();
			shell = null;
			offChapter?.();
			offChapter = null;
			offStart = renderStart(stage, model);
			return;
		}
		shell?.dispose();
		model.initNav();
		shell = mountShell(stage, model);
		const writer = running.opened.writer;
		offChapter?.();
		offChapter = writer.onChapterChanged(() => model.touch("stats"));
		if (running.readOnlyReason) model.notices.notify({ kind: "warning", key: "read-only", sticky: true, text: running.readOnlyReason });
		maybeShowReconciliation(model);
	};
	// Edit ▸ Undo and Redo are app menu items (the native ones would not reach CodeMirror's own history): they act on what is focused.
	await host.listen("menu", (id) => {
		if (id !== "undo" && id !== "redo") return;
		if (themeModeUndoRedo(id)) return;
		if (model.editors?.[id]()) return;
		if (undoRedoFocusedField(id)) return; // a plot note, synopsis or description: its own history
		document.execCommand(id); // a rename or settings field
	});
	model.subscribe("project", draw);
	controller.menuHandler = (id) => handleMenu(model, id);
	syncMenuState(model);
	await controller.start();
	draw();
	return model;
}
