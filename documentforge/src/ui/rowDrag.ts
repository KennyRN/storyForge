import { el } from "../../../shared/kit/dom";
import { hideTooltip } from "../../../shared/kit/tooltip";

/** Further than this with the button down, and a press on a row is a drag. */
const STARTS_AFTER = 5;
/** This near its top or bottom, the home zone scrolls. */
const EDGE = 12;

export interface RowDragHooks {
	/** The name of the row's document or folder, and whether it is at home itself. */
	about(path: string): { name: string; atHome: boolean } | null;
	/** The rows at home that can be dropped between, top to bottom. */
	homeTops(): { path: string; node: HTMLElement }[];
	/** For a row in a folder at home: the rows beside it in that folder. */
	beside(path: string): { path: string; node: HTMLElement }[];
	/** Dropped among the rows beside it, before the row given or last. */
	reorder(path: string, before: string | null): void;
	/** Dropped at home, before the row given or last. */
	toHome(path: string, before: string | null): void;
	fromHome(path: string): void;
}

/**
 * Dragging a row to the home zone, within it, or out of it again. In a folder at home, what is in it is put in order the same way. While something is dragged the zone shows, even when it is empty, and a line says
 * where the row will land. Escape, or a drop anywhere else, changes nothing. Pointer events, not the browser's own drag and drop: the shell keeps
 * that for files.
 */
export function installRowDrag(tree: HTMLElement, home: HTMLElement, list: HTMLElement, hooks: RowDragHooks): void {
	const line = el("div", { class: "df-drop-line" });
	const over = (e: PointerEvent, of: HTMLElement): boolean => {
		const r = of.getBoundingClientRect();
		return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
	};
	// A press on a row would begin a selection, which then grows over the editors' text as the pointer moves (in WebKit whatever the rows' own
	// `user-select` says). Refusing it also refuses the focus, so that is given by hand.
	tree.addEventListener("mousedown", (e) => {
		if (e.button !== 0 || !(e.target instanceof Element) || e.target.closest("button, input")) return;
		const row = e.target.closest<HTMLElement>(".df-row");
		if (!row) return;
		e.preventDefault();
		row.focus({ preventScroll: true });
	});
	tree.addEventListener("pointerdown", (down) => {
		if (down.button !== 0 || down.pointerType === "touch" || !(down.target instanceof Element) || down.target.closest("button, input")) return;
		const path = down.target.closest<HTMLElement>(".df-row")?.dataset.path;
		const row = path === undefined ? null : hooks.about(path);
		if (path === undefined || !row) return;
		let label: HTMLElement | null = null;
		let drop: (() => void) | null = null;
		const begin = (): void => {
			hideTooltip();
			label = el("div", { class: "df-drag-label", text: row.name });
			document.body.append(label);
			tree.classList.add("is-dragging");
			tree.setPointerCapture(down.pointerId);
		};
		const move = (e: PointerEvent): void => {
			if (!label) {
				if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < STARTS_AFTER) return;
				begin();
			}
			label!.style.transform = `translate(${e.clientX + 10}px, ${e.clientY + 8}px)`;
			line.remove();
			drop = null;
			const atHome = over(e, home);
			home.classList.toggle("is-over", atHome);
			list.classList.toggle("is-over", row.atHome && !atHome && over(e, list));
			if (atHome) {
				const box = home.getBoundingClientRect();
				if (e.clientY < box.top + EDGE) home.scrollTop -= EDGE;
				else if (e.clientY > box.bottom - EDGE) home.scrollTop += EDGE;
				const beside = hooks.beside(path);
				const group = beside[0]?.node.parentElement;
				const within = !!group && over(e, group);
				const tops = within ? beside : hooks.homeTops();
				const next = tops.find((t) => e.clientY < t.node.getBoundingClientRect().top + t.node.offsetHeight / 2) ?? null;
				if (tops.length) {
					const r = next?.node.getBoundingClientRect();
					const last = (within ? group : home.lastElementChild!).getBoundingClientRect().bottom;
					line.style.top = `${(r ? r.top : last) - box.top + home.scrollTop - 1}px`;
					line.style.left = `${tops[0].node.getBoundingClientRect().left - box.left}px`;
					home.append(line);
				}
				drop = () => (within ? hooks.reorder : hooks.toHome)(path, next?.path ?? null);
			} else if (list.classList.contains("is-over")) drop = () => hooks.fromHome(path);
		};
		const end = (drops: boolean): void => {
			tree.removeEventListener("pointermove", move);
			tree.removeEventListener("pointerup", up);
			tree.removeEventListener("pointercancel", stop);
			window.removeEventListener("blur", stop);
			document.removeEventListener("keydown", key, true);
			if (!label) return;
			label.remove();
			line.remove();
			for (const e of [tree, home, list]) e.classList.remove("is-dragging", "is-over");
			if (tree.hasPointerCapture(down.pointerId)) tree.releasePointerCapture(down.pointerId);
			// The click that ends a drag is not a choice of the row.
			const swallow = (e: Event): void => e.stopPropagation();
			window.addEventListener("click", swallow, { capture: true, once: true });
			setTimeout(() => window.removeEventListener("click", swallow, true));
			if (drops) drop?.();
		};
		const up = (): void => end(true);
		const stop = (): void => end(false);
		const key = (e: KeyboardEvent): void => {
			if (e.key !== "Escape" || !label) return;
			e.preventDefault();
			e.stopPropagation();
			end(false);
		};
		tree.addEventListener("pointermove", move);
		tree.addEventListener("pointerup", up);
		tree.addEventListener("pointercancel", stop);
		window.addEventListener("blur", stop);
		document.addEventListener("keydown", key, true);
	});
}
