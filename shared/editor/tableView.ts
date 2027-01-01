import { syntaxTree } from "@codemirror/language";
import { EditorSelection, StateField, type EditorState, type Range } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { classifierOf, linksFacet } from "./links";
import { primaryModifier } from "./platform";
import { tableGrids, type TableGrid } from "./tables";

/** A table drawn as a grid in place of its markdown. A click puts the caret in that cell's text, which shows the markdown; ⌘-click opens a link. */
class TableWidget extends WidgetType {
	private readonly key: string;
	constructor(private readonly grid: TableGrid) {
		super();
		this.key = JSON.stringify([grid.align, grid.rows]);
	}
	eq(other: TableWidget): boolean {
		return other.key === this.key;
	}
	get estimatedHeight(): number {
		return this.grid.rows.length * 40;
	}
	toDOM(view: EditorView): HTMLElement {
		const wrap = document.createElement("div");
		wrap.className = "sf-table-wrap";
		const table = document.createElement("table");
		table.className = "sf-table";
		this.grid.rows.forEach((cells, r) => {
			const row = table.insertRow();
			if (r === 0) row.className = "sf-table-head";
			cells.forEach((cell, c) => {
				const box = document.createElement(r === 0 ? "th" : "td");
				if (r === 0) box.setAttribute("scope", "col");
				if (this.grid.align[c]) box.style.textAlign = this.grid.align[c];
				box.dataset.end = String(cell.end);
				for (const piece of cell.pieces) {
					if (!piece.cls) {
						box.append(piece.text);
						continue;
					}
					const span = document.createElement("span");
					for (const [name, value] of Object.entries(piece.attrs ?? {})) span.setAttribute(name, value);
					span.className = piece.cls;
					if (piece.target !== undefined) span.dataset.linkTarget = piece.target;
					span.textContent = piece.text;
					box.append(span);
				}
				row.append(box);
			});
		});
		wrap.addEventListener("mousedown", (event) => {
			if (event.button !== 0) return;
			const on = event.target as HTMLElement;
			const target = on.closest<HTMLElement>("[data-link-target]")?.dataset.linkTarget;
			if (target !== undefined && primaryModifier(event)) view.state.facet(linksFacet)?.open(target);
			else if (view.state.readOnly || event.shiftKey) return; // the editor's own
			else {
				const end = Number(on.closest<HTMLElement>("[data-end]")?.dataset.end ?? 0);
				view.focus();
				view.dispatch({ selection: EditorSelection.cursor(Math.min(view.posAtDOM(wrap) + end, view.state.doc.length)), userEvent: "select.pointer" });
			}
			event.preventDefault();
			event.stopPropagation();
		});
		wrap.append(table);
		return wrap;
	}
	ignoreEvent(): boolean {
		return false;
	}
}

/** The tables that are drawn: every one without the caret or a selection in it. Read-only text has nothing to edit, so all of its tables are. */
function build(state: EditorState): DecorationSet {
	const decos: Range<Decoration>[] = [];
	for (const grid of tableGrids(syntaxTree(state), state.doc.toString(), classifierOf(state))) {
		if (!state.readOnly && state.selection.ranges.some((r) => r.from <= grid.to && r.to >= grid.from)) continue;
		decos.push(Decoration.replace({ widget: new TableWidget(grid), block: true }).range(grid.from, grid.to));
	}
	return Decoration.set(decos);
}

/** A field, not a view plugin: a decoration that replaces whole lines has to be known before the view is measured. Display only, as all the dressing is. */
export const drawnTables = StateField.define<DecorationSet>({
	create: build,
	update: (value, tr) => (tr.docChanged || tr.selection || tr.reconfigured || syntaxTree(tr.state) !== syntaxTree(tr.startState) ? build(tr.state) : value),
	provide: (field) => EditorView.decorations.from(field),
});

/** True if the table starting at `pos` (or on its line) is drawn as a grid, so its source needs no dressing. */
export function isDrawn(state: EditorState, pos: number): boolean {
	let found = false;
	state.field(drawnTables, false)?.between(pos, pos, (from, to) => void (found ||= from <= pos && pos <= to));
	return found;
}

/** ↑ and ↓ go into a drawn table, which shows its markdown, rather than over it. Anywhere else they are the editor's own. */
const into = (forward: boolean) => (view: EditorView): boolean => {
	const { selection, doc } = view.state;
	const range = selection.main;
	if (view.state.readOnly || !range.empty || selection.ranges.length > 1) return false;
	const next = view.moveVertically(range, forward).head;
	let at: number | null = null;
	view.state.field(drawnTables).between(Math.min(range.head, next), Math.max(range.head, next), (from, to) => {
		if (forward ? from <= range.head : to >= range.head) return;
		at = forward ? (at === null ? from : Math.min(at, from)) : Math.max(at ?? 0, doc.lineAt(to).from);
	});
	if (at === null) return false;
	view.dispatch({ selection: EditorSelection.cursor(at), scrollIntoView: true, userEvent: "select" });
	return true;
};
export const tableKeymap = [
	{ key: "ArrowUp", run: into(false) },
	{ key: "ArrowDown", run: into(true) },
];
