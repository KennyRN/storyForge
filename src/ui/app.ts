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
import { mountIdeas } from "./ideas/ideasScreen";
import { fontsPageUndoRedo, isFontsPageOpen, leaveFontsPageNow } from "./fontsPage/fontsPage";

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

	// Whether the window is active, for the selection's neutral grey when it is not (theme/base.css).
	const markWindow = (): void => void (document.documentElement.dataset.window = document.hasFocus() ? "active" : "inactive");
	window.addEventListener("focus", markWindow);
	window.addEventListener("blur", markWindow);
	markWindow();
	// The project's fonts and formatting colours. Every other colour is Forge: Temper's (theme/purposes.css). The Fonts page draws its own unsaved choices while it is open, and puts these back on leaving.
	const applyLook = (): void => {
		if (!isFontsPageOpen()) applyAppearance(model.running?.settings.values);
	};
	model.subscribe(["settings", "project"], applyLook);
	applyLook();

	/** What the stage shows: a project, Ideas, or null for the start screen. */
	let shown: unknown = undefined;
	let shell: { dispose(): void } | null = null;
	let offChapter: (() => void) | null = null;
	let offStart: (() => void) | null = null;
	const draw = (): void => {
		const running = model.running;
		const wanted = running ?? (model.ideasOpen ? "ideas" : null);
		// The controller touches every topic when it applies an outside change: only a different project (or none) redraws the stage.
		if (wanted === shown) return;
		shown = wanted;
		leaveFontsPageNow(model); // a project closing or changing under the Fonts page ends it
		offStart?.();
		offStart = null;
		if (!running) {
			shell?.dispose();
			shell = null;
			offChapter?.();
			offChapter = null;
			offStart = model.ideasOpen ? mountIdeas(stage, model) : renderStart(stage, model);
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
		if (fontsPageUndoRedo(id)) return;
		if (model.ideas?.undoRedo(id)) return;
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
