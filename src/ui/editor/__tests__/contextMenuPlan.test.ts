import { describe, expect, it } from "vitest";
import { codexLinkMarkdown } from "../../../core/codexLinks";
import { menuRows, selectionLinkable, shortcutText, unlinked, whichMenu, wholeLink, type RowContext } from "../contextMenuPlan";

const base: RowContext = { kind: "caret", inChapter: true, readOnly: false, typewriterOn: false, typewriterAvailable: true, hasPrevious: true, hasNext: true, canAddChapter: true, linkable: true, linkIsEntry: true, wordsInSelection: 42, hasEntries: true, pasteWorks: false };
const labels = (c: Partial<RowContext>) => menuRows({ ...base, ...c }).map((r) => (r.gapBefore ? `|${r.label}` : r.label));

describe("which menu opens", () => {
	it("a click inside a selection keeps it, even over a link", () => {
		expect(whichMenu({ selection: { from: 5, to: 20 }, pos: 10, link: { from: 8, to: 14 } })).toEqual({ kind: "selection", caretTo: null });
	});
	it("a click on a link outside the selection opens the link's menu and moves nothing", () => {
		expect(whichMenu({ selection: { from: 1, to: 3 }, pos: 10, link: { from: 8, to: 14 } })).toEqual({ kind: "link", caretTo: null });
	});
	it("a click elsewhere puts the caret there", () => {
		expect(whichMenu({ selection: { from: 1, to: 3 }, pos: 30, link: null })).toEqual({ kind: "caret", caretTo: 30 });
	});
	it("the keyboard opens the menu that fits at the caret", () => {
		expect(whichMenu({ selection: { from: 4, to: 4 }, pos: null, link: null }).kind).toBe("caret");
		expect(whichMenu({ selection: { from: 4, to: 4 }, pos: null, link: { from: 2, to: 9 } }).kind).toBe("link");
		expect(whichMenu({ selection: { from: 4, to: 9 }, pos: null, link: { from: 2, to: 9 } }).kind).toBe("selection");
	});
});

describe("the rows", () => {
	it("the caret's menu has Kenny's order and gaps", () => {
		expect(labels({})).toEqual(["Paste", "Select Paragraph", "Select All", "Find…", "|Typewriter Scrolling", "Special Characters", "Link to Codex Entry…", "|Previous Chapter", "Next Chapter", "New Chapter"]);
	});
	it("a selection's menu", () => {
		expect(labels({ kind: "selection" })).toEqual(["Cut", "Copy", "Paste", "|Bold", "Italic", "|Link to Codex Entry…", "New Codex Entry…", "|42 words"]);
	});
	it("a link's menu", () => {
		expect(labels({ kind: "link" })).toEqual(["Open Codex Entry", "Show in Codex Tab", "|Cut", "Copy", "Paste", "|Remove Link"]);
	});
	it("in the context panel the chapter rows and Typewriter Scrolling go, and no gap is left at the end", () => {
		const rows = labels({ inChapter: false });
		expect(rows).toEqual(["Paste", "Select Paragraph", "Select All", "Find…", "|Special Characters", "Link to Codex Entry…"]);
	});
	it("greys, never hides: the ends of the chapters, a link that isn't an entry, read-only text", () => {
		const grey = (c: Partial<RowContext>) => menuRows({ ...base, ...c }).filter((r) => r.disabled).map((r) => r.label);
		expect(grey({ hasPrevious: false, hasNext: false })).toEqual(expect.arrayContaining(["Previous Chapter", "Next Chapter"]));
		expect(grey({ kind: "link", linkIsEntry: false })).toEqual(expect.arrayContaining(["Open Codex Entry", "Show in Codex Tab"]));
		expect(grey({ kind: "selection", readOnly: true })).toEqual(["Cut", "Paste", "Bold", "Italic", "Link to Codex Entry…", "New Codex Entry…"]);
		expect(grey({ kind: "selection", linkable: false })).toEqual(expect.arrayContaining(["Link to Codex Entry…", "New Codex Entry…"]));
	});
	it("Paste is greyed with a reason until the clipboard can be read without a prompt", () => {
		const paste = menuRows(base)[0];
		expect(paste.disabled).toBe(true);
		expect(menuRows({ ...base, pasteWorks: true })[0].disabled).toBeUndefined();
	});
	it("the word count is a quiet line", () => {
		expect(menuRows({ ...base, kind: "selection", wordsInSelection: 1 }).at(-1)).toMatchObject({ label: "1 word", quiet: true });
	});
	it("Typewriter Scrolling is ticked when on", () => {
		expect(menuRows({ ...base, typewriterOn: true }).find((r) => r.id === "typewriter")?.checked).toBe(true);
	});
});

describe("links", () => {
	it("shortcuts take each platform's form", () => {
		expect(shortcutText("⌘V", false)).toBe("⌘V");
		expect(shortcutText("⌘V", true)).toBe("Ctrl+V");
		expect(shortcutText("⌘↩", true)).toBe("Ctrl+Enter");
	});
	it("Cut and Copy on a link take the whole link", () => {
		const doc = "She met [Jane Harbour](../Codex/Jane%20Harbour.md) there.";
		expect(wholeLink(doc, { from: 8, to: 50 })).toBe("[Jane Harbour](../Codex/Jane%20Harbour.md)");
	});
	it("Remove Link keeps the words", () => {
		expect(unlinked("[Jane Harbour](../Codex/Jane%20Harbour.md)")).toBe("Jane Harbour");
		expect(unlinked(codexLinkMarkdown("Library/Book/ch.md", "Codex/A [b].md", "A [b]"))).toBe("A [b]");
	});
	it("the link written from a selection or a caret is the one typing [[ writes", () => {
		expect(codexLinkMarkdown("Library/Book/ch.md", "Codex/Jane Harbour.md", "the captain")).toBe("[the captain](../../Codex/Jane%20Harbour.md)");
		expect(codexLinkMarkdown("Library/Book/ch.md", "Codex/Jane Harbour.md", "Jane Harbour")).toBe("[Jane Harbour](../../Codex/Jane%20Harbour.md)");
	});
	it("a selection that crosses paragraphs or touches protected text can't be linked", () => {
		expect(selectionLinkable("one two", false)).toBe(true);
		expect(selectionLinkable("one\n\ntwo", false)).toBe(false);
		expect(selectionLinkable("one two", true)).toBe(false);
	});
});
