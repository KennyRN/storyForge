import type { AppModel } from "../model";
import { SIDES } from "../sides";

/**
 * Where the open Codex entry sits. On the editing side it is in the left panel, under the Codex list it was chosen from (the list
 * three tenths, the entry seven), so the context panel is the tools' and the scores' alone; everywhere else it is in the context
 * panel. It is the same element moved, so the open note, its undo and its caret go with it.
 *
 * Opening an entry brings its row to the top of the list, or as near as the list's end allows; closing it puts the list back where it was scrolled to.
 */
export function codexEntryPanel(model: AppModel, entry: HTMLElement, left: HTMLElement, goHome: () => void): { place(): void } {
	/** The entry the list was last scrolled for, and where the list was before the first one opened; null while none is under the list. */
	let shown: { path: string; before: number } | null = null;

	const move = (to: () => void): void => {
		const scroller = entry.querySelector(".cm-scroller");
		const at = scroller?.scrollTop ?? 0;
		to();
		if (scroller) scroller.scrollTop = at; // an element loses its scroll when it is moved
	};

	const toTop = (list: HTMLElement): void => {
		const row = list.querySelector<HTMLElement>(".is-active");
		if (!row) return; // filtered out, or in a closed folder
		list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - parseFloat(getComputedStyle(list).paddingTop);
	};

	return {
		place() {
			const pane = left.dataset.face === "storytelling" ? left.querySelector<HTMLElement>(".sf-codex-pane") : null;
			const list = pane?.querySelector<HTMLElement>(".sf-codex-tree");
			const under = !!pane && SIDES[model.nav.face].tools;
			const path = under ? (model.editors?.pathIn("lore") ?? null) : null;
			const before = shown?.before ?? list?.scrollTop ?? 0; // read before the list changes height
			if (under && entry.parentElement !== pane) move(() => pane.append(entry));
			else if (!under && pane?.contains(entry)) move(goHome);
			pane?.classList.toggle("has-entry", !!path);
			if (path === (shown?.path ?? null)) return;
			shown = path ? { path, before } : null;
			// After the list has redrawn with the row marked.
			if (list) queueMicrotask(() => (shown ? toTop(list) : (list.scrollTop = before)));
		},
	};
}
