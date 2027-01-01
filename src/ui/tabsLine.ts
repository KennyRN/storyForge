import type { AppModel } from "./model";
import { stageOf } from "./stageOf";

/** The tab icons have no box since Brief 31, and each is its own shape, so the line is the grid's: icons on a 24 px grid keep 3 px clear at the top and foot. */
const MARGIN = 3 / 24;

/**
 * The library tabs' icon line, measured once (Tweaks 2, §1.1; Brief 31): where the drawing begins and ends, not the icon element's box, which includes the
 * grid's own margin. Everything that lines up with the tabs uses these two lines: the titles' baseline sits on `bottom` (the novel and series pages, and the
 * series context panel's title), and the Codex and Archive pages start at `top`. Null when the tabs are not on that stage (the storytelling side), or it isn't
 * drawn (hidden under the Fonts page).
 */
export function tabIconLine(stage: ParentNode): { top: number; bottom: number } | null {
	const icon = stage.querySelector(".sf-rail .sf-tab svg")?.getBoundingClientRect();
	if (!icon || icon.height === 0) return null;
	return { top: icon.top + icon.height * MARGIN, bottom: icon.bottom - icon.height * MARGIN };
}

/** Publishes the icons' top as `--tabs-top` on the page, recalculated when the layout changes (a resize, a face or tab change, the fonts loading), as the resting grid is. */
export function mountTabsLine(host: HTMLElement, model: AppModel): () => void {
	let frame = 0;
	const apply = (): void => {
		frame = 0;
		const line = tabIconLine(stageOf(host));
		if (line) document.documentElement.style.setProperty("--tabs-top", `${Math.round(line.top * 100) / 100}px`);
	};
	const soon = (): void => {
		if (!frame) frame = requestAnimationFrame(apply);
	};
	window.addEventListener("resize", soon);
	const off = model.subscribe(["nav", "face", "settings"], soon);
	const watch = typeof ResizeObserver !== "undefined" ? new ResizeObserver(soon) : null;
	watch?.observe(document.body);
	void document.fonts?.ready.then(soon);
	soon();
	return () => {
		window.removeEventListener("resize", soon);
		off();
		watch?.disconnect();
		if (frame) cancelAnimationFrame(frame);
	};
}
