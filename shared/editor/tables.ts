import { syntaxTree } from "@codemirror/language";
import { Prec, StateField, type EditorState, type Range } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, keymap, type DecorationSet } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";
import { dressingPlan, type PlanItem } from "./dressingPlan";
import { entityText } from "./entity";
import { imageElement } from "./images";
import { classifierOf, linksFacet } from "./links";

/**
 * A table is drawn as a grid while the caret is out of it, and as the text that makes it while the caret is in it. Display only, like the
 * rest of the dressing. A table inside a quote or a list keeps its text, with the bars muted.
 */
type Align = "left" | "center" | "right" | null;
interface Cell {
	from: number;
	to: number;
	items: PlanItem[];
}
export interface TablePlan {
	align: Align[];
	/** The header row first. An empty cell is null. */
	rows: (Cell | null)[][];
}

/** The table's columns and cells. `plan` is the dressing of a cell's text. */
export function tablePlan(table: SyntaxNode, text: string, plan: (from: number, to: number) => PlanItem[]): TablePlan {
	const line = table.getChild("TableDelimiter");
	const align = (line ? text.slice(line.from, line.to) : "")
		.trim()
		.replace(/^\||\|$/g, "")
		.split("|")
		.map((c): Align => {
			const s = c.trim();
			return s.startsWith(":") && s.endsWith(":") && s.length > 1 ? "center" : s.endsWith(":") ? "right" : s.startsWith(":") ? "left" : null;
		});
	const rows: (Cell | null)[][] = [];
	for (let row = table.firstChild; row; row = row.nextSibling) {
		if (row.name !== "TableHeader" && row.name !== "TableRow") continue;
		const cells: (Cell | null)[] = align.map(() => null);
		// The parser has no node for an empty cell, so a cell's column is the number of bars before it.
		let column = text.slice(row.from, row.to).trimStart().startsWith("|") ? -1 : 0;
		for (let c = row.firstChild; c; c = c.nextSibling) {
			if (c.name === "TableDelimiter") column++;
			else if (c.name === "TableCell" && column < cells.length) cells[column] = { from: c.from, to: c.to, items: plan(c.from, c.to) };
		}
		rows.push(cells);
	}
	return { align, rows };
}

/** A cell's text as it is dressed. Each run knows its place in the table, so a click can put the caret there. */
function drawCell(into: HTMLElement, cell: Cell, text: string, start: number, view: EditorView): void {
	const edges = new Set([cell.from, cell.to]);
	for (const i of cell.items) if (i.t !== "line") for (const at of [i.from, i.to]) if (at > cell.from && at < cell.to) edges.add(at);
	const at = [...edges].sort((a, b) => a - b);
	const images = view.state.facet(linksFacet)?.images;
	for (let n = 0; n + 1 < at.length; n++) {
		const [from, to] = [at[n], at[n + 1]];
		const over = cell.items.filter((i): i is Exclude<PlanItem, { t: "line" }> => i.t !== "line" && i.from <= from && i.to >= to);
		if (over.some((i) => i.t === "hide")) continue;
		let run: HTMLElement | null = null;
		const drawn = over.find((i) => i.t === "break" || i.t === "entity" || i.t === "image");
		if (drawn) {
			if (drawn.from !== from) continue;
			if (drawn.t === "break") run = document.createElement("br");
			else if (drawn.t === "image" && images) run = imageElement(images, drawn.target, drawn.alt, () => view.requestMeasure());
		}
		if (!run) {
			run = document.createElement("span");
			run.textContent = drawn?.t === "entity" ? entityText(drawn.code) : text.slice(from, to);
		}
		for (const i of over)
			if (i.t === "mark") {
				run.classList.add(...i.cls.split(" "));
				for (const [k, v] of Object.entries(i.attrs ?? {})) run.setAttribute(k, v);
			}
		run.dataset.at = String(from - start);
		into.append(run);
	}
}

class TableWidget extends WidgetType {
	private readonly key: string;
	constructor(
		private readonly plan: TablePlan,
		private readonly text: string,
		private readonly start: number,
		private readonly end: number,
	) {
		super();
		// Where the table is doesn't change how it is drawn.
		this.key = text.slice(start, end) + JSON.stringify(plan, (k, v) => (/^(from|to|at)$/.test(k) ? (v as number) - start : v));
	}
	eq(other: TableWidget): boolean {
		return other.key === this.key;
	}
	toDOM(view: EditorView): HTMLElement {
		const { align, rows } = this.plan;
		const host = document.createElement("div");
		host.className = "sf-table";
		const table = host.appendChild(document.createElement("table"));
		rows.forEach((cells, r) => {
			const part = r === 0 ? table.createTHead() : (table.tBodies[0] ?? table.createTBody());
			const row = part.insertRow();
			cells.forEach((cell, c) => {
				const box = row.appendChild(document.createElement(r === 0 ? "th" : "td"));
				if (align[c]) box.style.textAlign = align[c]!;
				if (r === 0) box.scope = "col";
				const near = cell ?? cells.slice(0, c).reverse().find((x) => x) ?? rows[0].find((x) => x);
				box.dataset.at = String((near?.from ?? this.start) - this.start);
				if (cell) drawCell(box, cell, this.text, this.start, view);
			});
		});
		return host;
	}
	get estimatedHeight(): number {
		return this.plan.rows.length * 36;
	}
	ignoreEvent(): boolean {
		return false;
	}
}

/** Where in the text a click on a drawn table falls, or null for a click anywhere else. */
export function placeInTable(view: EditorView, target: EventTarget | null): number | null {
	const cell = target instanceof Element ? target.closest<HTMLElement>(".sf-table [data-at]") : null;
	return cell ? view.posAtDOM(cell.closest(".sf-table")!) + Number(cell.dataset.at) : null;
}

const spans = (state: EditorState): { from: number; to: number; node: SyntaxNode }[] => {
	const out: { from: number; to: number; node: SyntaxNode }[] = [];
	for (let n = syntaxTree(state).topNode.firstChild; n; n = n.nextSibling) if (n.name === "Table") out.push({ from: state.doc.lineAt(n.from).from, to: state.doc.lineAt(n.to).to, node: n });
	return out;
};

function build(state: EditorState): DecorationSet {
	const out: Range<Decoration>[] = [];
	const found = spans(state);
	if (!found.length) return Decoration.none;
	const text = state.doc.toString();
	const tree = syntaxTree(state);
	const classify = classifierOf(state);
	const withImages = !!state.facet(linksFacet)?.images;
	for (const { from, to, node } of found) {
		if (state.selection.ranges.some((r) => r.from <= to && r.to >= from)) continue;
		const plan = tablePlan(node, text, (a, b) => dressingPlan(tree, text, () => false, { from: a, to: b }, classify, withImages));
		out.push(Decoration.replace({ widget: new TableWidget(plan, text, from, to), block: true }).range(from, to));
	}
	return Decoration.set(out);
}

/** Drawn from a state field, as the editor asks of anything that replaces whole lines. */
const grids = StateField.define<DecorationSet>({
	create: build,
	update(value, tr) {
		return tr.docChanged || tr.selection || syntaxTree(tr.state) !== syntaxTree(tr.startState) ? build(tr.state) : value;
	},
	provide: (f) => EditorView.decorations.from(f),
});

/** A plain click in a cell puts the caret in its text. */
const click = EditorView.domEventHandlers({
	mousedown(event, view) {
		if (event.button !== 0 || event.metaKey || event.ctrlKey) return false;
		const at = placeInTable(view, event.target);
		if (at === null) return false;
		event.preventDefault();
		view.dispatch({ selection: { anchor: at } });
		view.focus();
		return true;
	},
});

/** Up and down go into a drawn table, where they would otherwise step over it: to its first line from above, its last from below. */
const step = (down: boolean) => (view: EditorView): boolean => {
	const { main, ranges } = view.state.selection;
	if (!main.empty || ranges.length > 1) return false;
	const { doc } = view.state;
	const line = doc.lineAt(main.head);
	const next = line.number + (down ? 1 : -1);
	if (next < 1 || next > doc.lines) return false;
	const to = doc.line(next);
	let drawn = false;
	view.state.field(grids).between(to.from, to.to, () => void (drawn = true));
	// On a line that wraps, the next row of it comes first.
	if (!drawn) return false;
	const { head } = view.moveVertically(main, down);
	if (head !== main.head && head >= line.from && head <= line.to) return false;
	view.dispatch({ selection: { anchor: Math.min(to.from + (main.head - line.from), to.to) }, scrollIntoView: true, userEvent: "select" });
	return true;
};
const keys = Prec.high(keymap.of([{ key: "ArrowDown", run: step(true) }, { key: "ArrowUp", run: step(false) }]));

export const tables = [grids, click, keys];
