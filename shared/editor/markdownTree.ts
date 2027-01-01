import { GFM, parser, type MarkdownConfig } from "@lezer/markdown";
import type { SyntaxNode, Tree } from "@lezer/common";

/**
 * The one markdown parse (Brief 20, decisions 149 and 157): `@lezer/markdown` with GitHub Flavored
 * Markdown's extensions (tables, task lists, strikethrough, autolinks) and a small footnote extension,
 * DOM-free. Everything that needs to know what a piece of text *is* (the dressing, protected text, the
 * alerts) asks the tree; nothing here changes a byte of text.
 */

const FOOTNOTE_LABEL = /^\[\^[^\s\]]+\]/;

/** GFM footnotes, which the parser's GFM set leaves out: `[^id]` in a line and `[^id]: text` as a block. */
const Footnote: MarkdownConfig = {
	defineNodes: [{ name: "FootnoteDefinition", block: true }, "FootnoteReference", "FootnoteMark"],
	parseBlock: [
		{
			name: "FootnoteDefinition",
			before: "LinkReference",
			parse(cx, line) {
				const m = /^\[\^[^\s\]]+\]:[ \t]*/.exec(line.text.slice(line.pos));
				if (!m) return false;
				const from = cx.lineStart + line.pos;
				const label = m[0].indexOf("]") + 1;
				const children = [cx.elt("FootnoteMark", from, from + label + 1)];
				// The definition is its first line plus any lines indented by four spaces or a tab.
				let to = cx.lineStart + line.text.length;
				while (cx.nextLine() && /^( {4}|\t)\S/.test(line.text)) to = cx.lineStart + line.text.length;
				cx.addElement(cx.elt("FootnoteDefinition", from, to, children));
				return true;
			},
		},
	],
	parseInline: [
		{
			name: "FootnoteReference",
			before: "Link",
			parse(cx, next, pos) {
				if (next !== 91 /* [ */ || cx.char(pos + 1) !== 94 /* ^ */) return -1;
				const m = FOOTNOTE_LABEL.exec(cx.slice(pos, Math.min(cx.end, pos + 80)));
				if (!m) return -1;
				return cx.addElement(cx.elt("FootnoteReference", pos, pos + m[0].length));
			},
		},
	],
};

const SPACE = /\s|^$/;
const PUNCTUATION = /[\p{P}\p{S}]/u;

/** `~x~`, which GitHub strikes through as it does `~~x~~`; the parser's GFM set reads only the second. The same rules for what may open and close. */
const SingleStrike: MarkdownConfig = {
	parseInline: [
		{
			name: "SingleStrikethrough",
			after: "Strikethrough",
			parse(cx, next, pos) {
				if (next !== 126 /* ~ */ || cx.char(pos + 1) === 126 || (pos > cx.offset && cx.char(pos - 1) === 126)) return -1;
				const before = cx.slice(pos - 1, pos);
				const after = cx.slice(pos + 1, pos + 2);
				const open = !SPACE.test(after) && (!PUNCTUATION.test(after) || SPACE.test(before) || PUNCTUATION.test(before));
				const close = !SPACE.test(before) && (!PUNCTUATION.test(before) || SPACE.test(after) || PUNCTUATION.test(after));
				return cx.addDelimiter(SINGLE, pos, pos + 1, open, close);
			},
		},
	],
};
const SINGLE = { resolve: "Strikethrough", mark: "StrikethroughMark" };

/**
 * Indented code is switched off (decision 22: fiction is often indented, and an indented paragraph after a blank
 * line must stay prose). GitHub would draw such a paragraph as code; the app deliberately does not.
 */
const NoIndentedCode: MarkdownConfig = { remove: ["IndentedCode"] };

export const markdownParser = parser.configure([GFM, SingleStrike, Footnote, NoIndentedCode]);

export function parseMarkdown(text: string): Tree {
	return markdownParser.parse(text);
}

export type Span = { from: number; to: number };

/** `<!-- … -->` as the parser reads it: inline within a paragraph, or a block starting a line (an unclosed block runs to the end). Never inside code. */
export function commentSpans(tree: Tree): Span[] {
	const out: Span[] = [];
	tree.iterate({
		enter(n) {
			if (n.name === "Comment" || n.name === "CommentBlock") out.push({ from: n.from, to: n.to });
		},
	});
	return out;
}

const normalLabel = (label: string): string => label.replace(/^\[|\]$/g, "").trim().replace(/\s+/g, " ").toLowerCase();
const definitions = new WeakMap<Tree, Map<string, string>>();

/** Where a link goes, as written: its own target, or that of the `[label]: target` line it names. Null for brackets that are no link. */
export function linkTarget(link: SyntaxNode, tree: Tree, slice: (from: number, to: number) => string): string | null {
	const own = link.getChild("URL");
	if (own) return slice(own.from, own.to);
	const marks = link.getChildren("LinkMark");
	if (marks.length < 2) return null;
	let known = definitions.get(tree);
	if (!known) {
		known = new Map();
		tree.iterate({
			enter(n) {
				if (n.name !== "LinkReference") return undefined;
				const label = n.node.getChild("LinkLabel");
				const url = n.node.getChild("URL");
				const key = label && normalLabel(slice(label.from, label.to));
				if (key && url && !known!.has(key)) known!.set(key, slice(url.from, url.to)); // the first of two wins
				return false;
			},
		});
		definitions.set(tree, known);
	}
	const label = link.getChild("LinkLabel");
	const named = label ? normalLabel(slice(label.from, label.to)) : "";
	return known.get(named || normalLabel(slice(marks[0].to, marks[1].from))) ?? null;
}

const NOT_SAID = new Set(["HeaderMark", "EmphasisMark", "CodeMark", "LinkMark", "URL", "LinkTitle", "LinkLabel", "StrikethroughMark", "HTMLTag", "Comment", "FootnoteReference"]);

/** Where the heading that `#name` points at starts, by GitHub's rule: lower case, spaces as hyphens, no punctuation, and `-1`, `-2` for repeats. */
export function headingAt(tree: Tree, slice: (from: number, to: number) => string, name: string): number | null {
	const seen = new Map<string, number>();
	let wanted = name.replace(/^#/, "");
	try {
		wanted = decodeURIComponent(wanted);
	} catch {
		/* as written */
	}
	wanted = wanted.toLowerCase();
	let found: number | null = null;
	tree.iterate({
		enter(n) {
			if (found !== null) return false;
			if (!/^(ATX|Setext)Heading/.test(n.name)) return undefined;
			let text = "";
			let at = n.from;
			n.node.toTree().iterate({
				enter(c) {
					if (!NOT_SAID.has(c.name)) return undefined;
					text += slice(at, n.from + c.from);
					at = n.from + c.to;
					return false;
				},
			});
			const slug = (text + slice(at, n.to)).trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "").replace(/ /g, "-");
			const times = seen.get(slug) ?? 0;
			seen.set(slug, times + 1);
			if ((times ? `${slug}-${times}` : slug) === wanted) found = n.from;
			return false;
		},
	});
	return found;
}

export type AlertKind = "note" | "tip" | "important" | "warning" | "caution";

export interface Alert {
	kind: AlertKind;
	/** The whole block quote. */
	from: number;
	to: number;
	/** The marker line, `[!TYPE]`, without the `>` before it. */
	marker: Span;
}

const ALERT_MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*$/i;

/**
 * GitHub's rule, as probed on 7 November 2026 (`docs/gfm.md` §8.1): a **top-level** block quote whose first
 * line is exactly `[!TYPE]` (any case, nothing else on the line) with at least one more line of content in
 * the quote. Anything else (text after the marker, an unknown type, no body, inside a list or another
 * quote) is an ordinary quote.
 */
export function alerts(tree: Tree, text: string): Alert[] {
	const out: Alert[] = [];
	for (let n: SyntaxNode | null = tree.topNode.firstChild; n; n = n.nextSibling) {
		if (n.name !== "Blockquote") continue;
		const lines = text.slice(n.from, n.to).split("\n").map((l) => l.replace(/^ {0,3}>[ \t]?/, ""));
		const kind = ALERT_MARKER.exec(lines[0]);
		if (!kind || !lines.slice(1).some((l) => l.trim() !== "")) continue;
		const lineStartOffset = text.slice(n.from, n.to).indexOf(lines[0]);
		const from = n.from + Math.max(lineStartOffset, 0);
		out.push({ kind: kind[1].toLowerCase() as AlertKind, from: n.from, to: n.to, marker: { from, to: from + lines[0].replace(/[ \t]+$/, "").length } });
	}
	return out;
}
