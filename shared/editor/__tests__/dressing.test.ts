import { describe, expect, it } from "vitest";
import { EditorSelection, EditorState } from "@codemirror/state";
import { imagePath } from "../images";
import { tablePlan } from "../tables";
import { headingAt, parseMarkdown } from "../markdownTree";
import { toggleEmphasis } from "../dressing";
import { dressingPlan, type PlanItem } from "../dressingPlan";

/** The plan for `text`, with the caret on the line holding `caretAt` (default: nowhere, so every marker is hidden). */
const plan = (text: string, caretAt = -1): PlanItem[] => {
	const active = (pos: number): boolean => {
		if (caretAt < 0) return false;
		const a = text.lastIndexOf("\n", caretAt - 1);
		const b = text.lastIndexOf("\n", pos - 1);
		return a === b;
	};
	return dressingPlan(parseMarkdown(text), text, active);
};
const marks = (text: string, cls: string, caretAt = -1) => plan(text, caretAt).filter((i) => i.t === "mark" && cls.split(" ").every((c) => i.cls.split(" ").includes(c))).map((i) => (i as { from: number; to: number }).from === undefined ? "" : text.slice((i as { from: number }).from, (i as { to: number }).to));
const hidden = (text: string, caretAt = -1) => plan(text, caretAt).filter((i) => i.t === "hide").map((i) => text.slice((i as { from: number }).from, (i as { to: number }).to));

describe("the dressing plan: emphasis, from the parse (CommonMark's rules)", () => {
	it("finds each marker style and hides the markers", () => {
		expect(marks("a *b* c", "sf-em")).toEqual(["b"]);
		expect(marks("a _b_ c", "sf-em")).toEqual(["b"]);
		expect(marks("a **b** c", "sf-strong")).toEqual(["b"]);
		expect(marks("a __b__ c", "sf-strong")).toEqual(["b"]);
		const t = "a ***b*** c";
		expect(marks(t, "sf-em")).toEqual(["b"]); // bold italic is one span on the inner text, with both classes
		expect(marks(t, "sf-strong")).toEqual(["b"]);
		expect(marks(t, "sf-strong sf-em")).toEqual(["b"]);
		expect(marks("a _**b**_ c", "sf-strong sf-em")).toEqual(["b"]);
		expect(marks("***b*** *c*", "sf-em")).toEqual(["b", "c"]);
		expect(hidden("a **b** c")).toEqual(["**", "**"]);
	});
	it("shows the markers, muted, on the caret's line", () => {
		const t = "a **b** c\nnext";
		expect(hidden(t, 3)).toEqual([]);
		expect(marks(t, "sf-marker", 3)).toEqual(["**", "**"]);
		expect(hidden(t, 12)).toEqual(["**", "**"]);
	});
	it("leaves plain what CommonMark leaves plain", () => {
		expect(marks("a * b * c", "sf-em")).toEqual([]);
		expect(marks("snake_case_name", "sf-em")).toEqual([]);
		expect(marks("\\*not\\* em", "sf-em")).toEqual([]);
		expect(marks("`*code*` and *em*", "sf-em")).toEqual(["em"]);
		expect(marks("*open only", "sf-em")).toEqual([]);
	});
	it("allows intraword asterisks and nested emphasis", () => {
		expect(marks("un*frigging*believable", "sf-em")).toEqual(["frigging"]);
		expect(marks("**bold *ital* bold**", "sf-em")).toEqual(["ital"]);
	});
});

describe("the dressing plan: the rest of GFM", () => {
	it("headings: a line class, the marker hidden, the text styled", () => {
		const t = "## Title";
		expect(plan(t).some((i) => i.t === "line" && i.cls === "sf-heading sf-heading-2")).toBe(true);
		expect(hidden(t)).toEqual(["## "]);
		expect(marks(t, "sf-heading-text")).toEqual(["Title"]);
		expect(plan("#hashtag").some((i) => i.t === "line")).toBe(false);
	});
	it("strikethrough, inline code and links hide their markers; a link shows only its text", () => {
		expect(marks("a ~~b~~ c", "sf-strike")).toEqual(["b"]);
		expect(marks("a `b` c", "sf-code")).toEqual(["b"]);
		const link = "see [Jane](../../Codex/Jane%20Harbour.md) now";
		expect(marks(link, "sf-link")).toEqual(["Jane"]);
		expect(hidden(link)).toEqual(["[", "](../../Codex/Jane%20Harbour.md)"]);
		expect(hidden(link, 5)).toEqual([]); // the caret's line shows the whole link
	});
	it("a bracket with no target, and an image, are left as plain source", () => {
		expect(marks("[just brackets]", "sf-link")).toEqual([]);
		expect(plan("![alt](pic.png)")).toEqual([]);
	});
	it("block quotes, fenced code, scene breaks, lists and tasks", () => {
		expect(plan("> quoted").some((i) => i.t === "line" && i.cls === "sf-quote")).toBe(true);
		expect(hidden("> quoted")).toEqual(["> "]);
		expect(plan("```\ncode\n```").filter((i) => i.t === "line" && i.cls === "sf-codeblock")).toHaveLength(3);
		expect(plan("***").some((i) => i.t === "line" && i.cls === "sf-hr")).toBe(true);
		expect(plan("- item").some((i) => i.t === "widget" && i.kind === "bullet")).toBe(true);
		expect(plan("- [ ] t").some((i) => i.t === "widget" && i.kind === "task-open")).toBe(true);
		const done = "- [x] t";
		expect(plan(done).some((i) => i.t === "widget" && i.kind === "task-done")).toBe(true);
		expect(marks(done, "sf-task-done")).toEqual([" t"]);
	});
	it("tables: pipes and the alignment row are muted, the header row is marked", () => {
		const t = "|a|b|\n|-|:-:|\n|1|2|";
		expect(marks(t, "sf-table-head")).toEqual(["|a|b|"]);
		expect(marks(t, "sf-marker")).toContain("|-|:-:|".slice(0, 0) + t.slice(6, 13));
	});
	it("footnotes and HTML comments", () => {
		expect(marks("x[^1]\n\n[^1]: n", "sf-footnote-ref")).toEqual(["[^1]"]);
		expect(marks("a <!-- c --> b", "sf-comment")).toEqual(["<!-- c -->"]);
		expect(marks("`<!-- c -->`", "sf-comment")).toEqual([]);
		expect(marks("%% not a comment %%", "sf-comment")).toEqual([]);
	});
	it("an alert gets its box and its label; away from the caret the marker is the label, on it the marker shows", () => {
		const t = "> [!NOTE]\n> body";
		expect(plan(t).filter((i) => i.t === "line" && i.cls.includes("sf-alert-note"))).toHaveLength(2);
		expect(plan(t).some((i) => i.t === "alert" && i.alert === "note")).toBe(true);
		expect(plan(t, 3).some((i) => i.t === "alert")).toBe(false);
		expect(marks(t, "sf-marker", 3)).toContain("[!NOTE]");
		// GitHub's plain quotes stay plain quotes
		expect(plan("> [!NOTE] text\n> body").some((i) => i.t === "alert")).toBe(false);
		expect(plan("> [!FOO]\n> body").some((i) => i.t === "alert")).toBe(false);
	});
	it("==highlights== and [[wiki links]] are plain text now (decision 157)", () => {
		expect(plan("a ==marked== b")).toEqual([]);
		expect(plan("see [[Jane]]")).toEqual([]);
	});
	it("an indented paragraph is prose (decision 22)", () => {
		expect(plan("one\n\n    indented").some((i) => i.t === "line" && i.cls === "sf-codeblock")).toBe(false);
	});
	it("a plan never describes a change: every span lies inside the text", () => {
		const t = "# H\n\n> [!TIP]\n> **b** [a](b.md) `c` ~~d~~\n\n- [x] t\n\n|a|\n|-|\n|1|";
		for (const i of plan(t)) {
			if (i.t === "line") expect(i.at).toBeLessThanOrEqual(t.length);
			else {
				expect(i.from).toBeGreaterThanOrEqual(0);
				expect(i.to).toBeLessThanOrEqual(t.length);
				expect(i.to).toBeGreaterThanOrEqual(i.from);
			}
		}
	});
});

describe("toggleEmphasis", () => {
	function run(doc: string, from: number, to: number, marker: "**" | "*") {
		const state = EditorState.create({ doc, selection: EditorSelection.single(from, to) });
		const next = state.update(toggleEmphasis(state, marker)).state;
		const sel = next.selection.main;
		return { doc: next.doc.toString(), selected: next.doc.sliceString(sel.from, sel.to) };
	}

	it("wraps a selection and keeps it selected", () => {
		expect(run("a word here", 2, 6, "**")).toEqual({ doc: "a **word** here", selected: "word" });
		expect(run("a word here", 2, 6, "*")).toEqual({ doc: "a *word* here", selected: "word" });
	});

	it("unwraps when the markers sit just outside or just inside the selection", () => {
		expect(run("a **word** here", 4, 8, "**")).toEqual({ doc: "a word here", selected: "word" });
		expect(run("a **word** here", 2, 10, "**")).toEqual({ doc: "a word here", selected: "word" });
		expect(run("a *word* here", 3, 7, "*")).toEqual({ doc: "a word here", selected: "word" });
	});

	it("does not take half of a bold marker for an italic one", () => {
		expect(run("a **word** here", 4, 8, "*")).toEqual({ doc: "a ***word*** here", selected: "word" });
	});

	it("inserts a pair with the caret between for an empty selection", () => {
		const state = EditorState.create({ doc: "ab", selection: EditorSelection.cursor(1) });
		const next = state.update(toggleEmphasis(state, "*")).state;
		expect(next.doc.toString()).toBe("a**b");
		expect(next.selection.main.head).toBe(2);
	});
});

describe("the dressing plan: the rest of what GitHub draws", () => {
	it("one tilde strikes through as two do, and a tilde meaning about is left alone", () => {
		expect(marks("a ~b c~ d ~~e~~", "sf-strike")).toEqual(["b c", "e"]);
		expect(hidden("~b~")).toEqual(["~", "~"]);
		for (const t of ["~5 to ~10 miles", "a ~ b ~ c", "~~~a~~~ b", "~a~~"]) expect([t, marks(t, "sf-strike")]).toEqual([t, []]);
	});
	it("a link named elsewhere is a link, and a label with nothing behind it is not", () => {
		const t = "[a][Site] [site][] [SITE] [none] [a][none]\n\n[site]: https://a.b 'T'\n[site]: https://c.d";
		const seen: string[] = [];
		dressingPlan(parseMarkdown(t), t, () => false, undefined, (target) => (seen.push(target), { kind: "live" }));
		expect(marks(t, "sf-link")).toEqual(["a", "site", "SITE"]);
		expect(seen).toEqual(["https://a.b", "https://a.b", "https://a.b"]);
	});
	it("the tags for raised, lowered, underlined and key text, in pairs only", () => {
		const t = "H<sub>2</sub>O 10<sup>th</sup> <ins>u</ins> <kbd>**K**</kbd> <b>x</b> <sub>open <i></b>";
		for (const [cls, text] of [["sf-sub", "2"], ["sf-sup", "th"], ["sf-ins", "u"], ["sf-kbd", "**K**"]]) expect(marks(t, cls)).toEqual([text]);
		expect(hidden(t)).not.toContain("<i>");
		expect(hidden("a<sub>b</sub>", 2)).toEqual([]);
		expect(marks("<sub>a<sub>b</sub>c</sub>", "sf-sub")).toEqual(["a<sub>b</sub>c", "b"]);
	});
	it("hides an escaping backslash, and one that breaks a line; draws an entity and a <br>", () => {
		expect(hidden("\\*not\\*")).toEqual(["\\", "\\"]);
		expect(hidden("C:\\dir")).toEqual([]);
		expect(hidden("one\\\ntwo")).toEqual(["\\"]);
		expect(plan("a &copy; b").filter((i) => i.t === "entity")).toHaveLength(1);
		expect(plan("a<br>b").filter((i) => i.t === "break")).toHaveLength(1);
		expect(hidden("a<br>\nb")).toEqual(["<br>"]);
	});
	it("a picture is drawn only where there are pictures", () => {
		const t = "![a *b*](p%20q.png 'T') ![c][x]\n\n[x]: y.png";
		const all = dressingPlan(parseMarkdown(t), t, () => false, undefined, undefined, true).filter((i) => i.t === "image") as { target: string; alt: string }[];
		expect(all.map((i) => [i.target, i.alt])).toEqual([["p%20q.png", "a *b*"], ["y.png", "c"]]);
		expect(plan(t).some((i) => i.t === "image")).toBe(false);
	});
	it("a quotation inside another has its own look", () => {
		expect(plan("> a\n> > b").filter((i) => i.t === "line" && i.cls === "sf-quote-2")).toHaveLength(1);
	});
	it("finds a heading by GitHub's name for it", () => {
		const t = "# My *Plan*: 2nd `go`!\n\n## Same\n\nSame\n----\n\n## Café au-lait";
		const at = (n: string): number | null => headingAt(parseMarkdown(t), (a, b) => t.slice(a, b), n);
		expect([at("#my-plan-2nd-go"), at("#same"), at("#same-1"), at("#caf%C3%A9-au-lait"), at("#same-2")]).toEqual([0, t.indexOf("## Same"), t.indexOf("Same\n-"), t.indexOf("## Caf"), null]);
	});
	it("a table's columns, alignment and empty cells", () => {
		const t = "| a | b | c |\n|:--|:-:|--:|\n| 1 |  | x \\| y |\n2 | 3 | 4 | 5";
		const node = parseMarkdown(t).topNode.firstChild!;
		const p = tablePlan(node, t, () => []);
		expect(p.align).toEqual(["left", "center", "right"]);
		expect(p.rows.map((r) => r.map((c) => c && t.slice(c.from, c.to)))).toEqual([["a", "b", "c"], ["1", null, "x \\| y"], ["2", "3", "4"]]);
	});
	it("says which pictures are never read", () => {
		expect(imagePath("a/b/c.md", "../pics/My%20cat.PNG")).toBe("a/pics/My cat.PNG");
		expect(imagePath("c.md", "/x.webp?raw=1")).toBe("x.webp");
		for (const bad of ["https://a.b/c.png", "//a.b/c.png", "data:image/png;base64,x", "../x.png", "x.svg", "x"]) expect(() => imagePath("c.md", bad), bad).toThrow();
	});
});
