import { el } from "../../../shared/kit/dom";

/** The side panels' widths in pixels, as the author set them, with the space round their cards. The main editor takes the rest. */
export interface Widths {
	tree: number;
	secondary: number;
}

export const LIMITS = { tree: { min: 180, max: 480 }, secondary: { min: 260, max: 1200 }, mainMin: 338 } as const;

/** The two dividers, a pixel each. */
const DIVIDERS = 2;

const clamp = (n: number, min: number, max: number): number => Math.round(Math.min(Math.max(n, min), Math.max(min, max)));

/** The main editor and the secondary one share what the tree leaves, the main one a little wider. */
export const defaultWidths = (win: number): Widths => ({ tree: 260, secondary: clamp((win - 260) * 0.44, LIMITS.secondary.min, LIMITS.secondary.max) });

/** The widths to draw in a window this wide. Too narrow for what was set, the secondary editor gives way first, then the tree. */
export function fitWidths(set: Widths, win: number): Widths {
	const room = win - DIVIDERS - LIMITS.mainMin;
	const tree = clamp(set.tree, LIMITS.tree.min, Math.min(LIMITS.tree.max, room - LIMITS.secondary.min));
	return { tree, secondary: clamp(set.secondary, LIMITS.secondary.min, Math.min(LIMITS.secondary.max, room - tree)) };
}

const STEP = 16;

/** A divider: drag it, or use the arrow keys. `grow` is 1 when dragging right widens the panel, -1 when it narrows it. */
export function divider(label: string, grow: 1 | -1, width: () => number, set: (px: number) => void): HTMLElement {
	const line = el("div", { class: "df-divider", attrs: { role: "separator", "aria-orientation": "vertical", "aria-label": label, tabindex: "0" } });
	line.addEventListener("pointerdown", (e) => {
		if (e.button !== 0) return;
		e.preventDefault();
		line.setPointerCapture(e.pointerId);
		const [from, start] = [e.clientX, width()];
		const move = (m: PointerEvent): void => set(start + (m.clientX - from) * grow);
		const end = (): void => {
			line.removeEventListener("pointermove", move);
			line.removeEventListener("pointerup", end);
			line.removeEventListener("pointercancel", end);
		};
		line.addEventListener("pointermove", move);
		line.addEventListener("pointerup", end);
		line.addEventListener("pointercancel", end);
	});
	line.addEventListener("keydown", (e) => {
		const way = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
		if (!way) return;
		e.preventDefault();
		set(width() + STEP * way * grow);
	});
	return line;
}
