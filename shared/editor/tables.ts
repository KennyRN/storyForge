import type { SyntaxNode, Tree } from "@lezer/common";
import type { LinkLook } from "./links";

/**
 * A markdown table as the grid it describes (Kenny, 1 January 2027), worked out from the parse tree and nothing else: DOM-free, as the rest of the
 * dressing's plan is. Nothing here changes a byte of the text.
 */
export interface CellPiece {
	text: string;
	/** The dressing's own classes, space-separated, or "". */
	cls: string;
	/** A link's target, as written. */
	target?: string;
	attrs?: Record<string, string>;
}
export interface TableCell {
	pieces: CellPiece[];
	/** Where the cell's text ends, from the start of the table: where a click puts the caret. */
	end: number;
}
export interface TableGrid {
	/** Whole lines, from the start of the first to the end of the last. */
	from: number;
	to: number;
	align: ("left" | "center" | "right" | "")[];
	/** The heading row, then the rest. Each has as many cells as the heading row, as GitHub draws them. */
	rows: TableCell[][];
}

const MARKS = new Set(["EmphasisMark", "StrikethroughMark", "CodeMark"]);
const CLASSES: Record<string, string> = { Emphasis: "sf-em", StrongEmphasis: "sf-strong", Strikethrough: "sf-strike", InlineCode: "sf-code", FootnoteReference: "sf-footnote-ref", Comment: "sf-comment", URL: "sf-weblink", Autolink: "sf-weblink" };

function piecesOf(cell: SyntaxNode, text: string, classify?: (target: string) => LinkLook): CellPiece[] {
	const out: CellPiece[] = [];
	const walk = (node: SyntaxNode, from: number, to: number, classes: readonly string[], link: Pick<CellPiece, "target" | "attrs">): void => {
		const emit = (a: number, b: number): void => {
			if (b > a) out.push({ text: text.slice(a, b), cls: classes.join(" "), ...link });
		};
		let at = from;
		for (let c = node.firstChild; c; c = c.nextSibling) {
			if (c.from < from || c.to > to) continue;
			emit(at, c.from);
			at = c.to;
			if (MARKS.has(c.name)) continue;
			if (c.name === "Escape") emit(c.from + 1, c.to);
			else if (c.name === "Link" && c.getChild("URL") && c.getChildren("LinkMark").length >= 3) {
				const url = c.getChild("URL")!;
				const [open, close] = c.getChildren("LinkMark");
				const target = text.slice(url.from, url.to);
				const look = classify?.(target);
				walk(c, open.to, close.from, [...classes, look ? `sf-link sf-link-${look.kind}` : "sf-link"], { target, ...(look ? { attrs: { ...look.attrs, ...(look.title ? { title: look.title } : {}) } } : {}) });
			} else if (c.name === "Image" || c.name === "Link") emit(c.from, c.to); // as the dressing leaves them: plain source
			else walk(c, c.from, c.to, CLASSES[c.name] ? [...classes, CLASSES[c.name]] : classes, link);
		}
		emit(at, to);
	};
	walk(cell, cell.from, cell.to, [], {});
	return out;
}

/** Every table that stands on its own (one inside a list or a quote keeps the muted source). */
export function tableGrids(tree: Tree, text: string, classify?: (target: string) => LinkLook): TableGrid[] {
	const out: TableGrid[] = [];
	for (let n: SyntaxNode | null = tree.topNode.firstChild; n; n = n.nextSibling) {
		if (n.name !== "Table") continue;
		const from = text.lastIndexOf("\n", n.from - 1) + 1;
		const end = text.indexOf("\n", n.to);
		const rule = n.getChild("TableDelimiter");
		if (!rule) continue;
		const align = text.slice(rule.from, rule.to).trim().replace(/^\||\|$/g, "").split("|").map((c) => {
			const s = c.trim();
			return s.startsWith(":") ? (s.endsWith(":") && s.length > 1 ? "center" : "left") : s.endsWith(":") ? "right" : "";
		});
		const rows = [...n.getChildren("TableHeader"), ...n.getChildren("TableRow")].map((row) => {
			const cells: TableCell[] = align.map(() => ({ pieces: [], end: row.to - from }));
			let column = row.firstChild?.name === "TableDelimiter" ? -1 : 0; // an empty cell has no node of its own, so the pipes do the counting
			for (let c = row.firstChild; c; c = c.nextSibling) {
				if (c.name === "TableDelimiter") column++;
				else if (c.name === "TableCell" && column < cells.length) cells[column] = { pieces: piecesOf(c, text, classify), end: c.to - from };
			}
			return cells;
		});
		out.push({ from, to: end === -1 ? text.length : end, align, rows });
	}
	return out;
}
