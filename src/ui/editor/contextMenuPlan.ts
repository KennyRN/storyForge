/**
 * The right-click menu's decisions (Brief 28): which of the three menus opens for a click, and which rows it has and which are greyed.
 * Pure and DOM-free, so each rule has a unit test. `contextMenu.ts` draws the rows and runs them.
 */
export type MenuKind = "caret" | "selection" | "link";

export interface ClickFacts {
	selection: { from: number; to: number };
	/** Where the pointer went down, or null for the keyboard (the menu key, Shift-F10: the menu opens at the caret). */
	pos: number | null;
	/** The link under the click (or, from the keyboard, at the caret). */
	link: { from: number; to: number } | null;
}

export interface WhichMenu {
	kind: MenuKind;
	/** The click lands outside the selection and not on a link: the selection goes and the caret goes here. Null: the selection and caret are left as they are. */
	caretTo: number | null;
}

/**
 * A click inside a selection keeps it and opens the selection's menu, even over a link. Anywhere else drops the selection: on a link it opens the
 * link's menu (and moves nothing, so the link's raw markup is not revealed and the words do not jump); otherwise the caret goes where you clicked.
 */
export function whichMenu(f: ClickFacts): WhichMenu {
	const { from, to } = f.selection;
	const has = from !== to;
	if (f.pos === null) {
		if (has) return { kind: "selection", caretTo: null };
		return { kind: f.link ? "link" : "caret", caretTo: null };
	}
	if (has && f.pos >= from && f.pos <= to) return { kind: "selection", caretTo: null };
	if (f.link) return { kind: "link", caretTo: null };
	return { kind: "caret", caretTo: f.pos };
}

export type RowId =
	| "paste"
	| "select-paragraph"
	| "select-all"
	| "find"
	| "typewriter"
	| "special-characters"
	| "link-to-entry"
	| "previous-chapter"
	| "next-chapter"
	| "new-chapter"
	| "cut"
	| "copy"
	| "bold"
	| "italic"
	| "new-entry"
	| "word-count"
	| "open-entry"
	| "show-in-codex"
	| "remove-link";

export interface Row {
	id: RowId;
	label: string;
	/** Mac form; `shortcutText` turns it into the platform's. */
	shortcut?: string;
	disabled?: boolean;
	/** Why it is greyed (the tooltip). */
	reason?: string;
	checked?: boolean;
	/** A line of information, not a choice. */
	quiet?: boolean;
	submenu?: boolean;
	/** A gap before this row (never at the start or end). */
	gapBefore?: boolean;
}

export interface RowContext {
	kind: MenuKind;
	/** The chapter editor (all the rows) or a Codex entry in the context panel (without the chapter rows and Typewriter Scrolling). */
	inChapter: boolean;
	readOnly: boolean;
	typewriterOn: boolean;
	typewriterAvailable: boolean;
	/** The chapter's neighbours among the placed chapters; both false in an unplaced chapter. */
	hasPrevious: boolean;
	hasNext: boolean;
	canAddChapter: boolean;
	/** The selection runs over one paragraph and touches no link, code or comment: a link may be made from it. */
	linkable: boolean;
	/** Whether a link is to a Codex entry that can be opened, and whether it is archived. */
	linkIsEntry: boolean;
	wordsInSelection: number;
	/** Whether the Codex has any entries to link to. */
	hasEntries: boolean;
	/** Paste from a page-drawn menu may need a prompt; when it can't be offered the row is greyed with a way to do it. */
	pasteWorks: boolean;
}

export const PASTE_REASON = "Press the paste key: the menu can't read the clipboard without asking each time.";

const READ_ONLY = "This text is read-only.";

/** The rows of a menu, in Kenny's order, with the gaps and the greyed rows. Greyed, never hidden. */
export function menuRows(c: RowContext): Row[] {
	const edits = (r: Row): Row => (c.readOnly ? { ...r, disabled: true, reason: READ_ONLY } : r);
	const paste: Row = c.readOnly ? { id: "paste", label: "Paste", shortcut: "⌘V", disabled: true, reason: READ_ONLY } : c.pasteWorks ? { id: "paste", label: "Paste", shortcut: "⌘V" } : { id: "paste", label: "Paste", shortcut: "⌘V", disabled: true, reason: PASTE_REASON };
	const linkRow = (): Row => {
		if (c.readOnly) return { id: "link-to-entry", label: "Link to Codex Entry…", disabled: true, reason: READ_ONLY };
		if (!c.hasEntries) return { id: "link-to-entry", label: "Link to Codex Entry…", disabled: true, reason: "The Codex has no entries yet." };
		if (!c.linkable) return { id: "link-to-entry", label: "Link to Codex Entry…", disabled: true, reason: "The selection crosses a paragraph or touches a link, code or a comment." };
		return { id: "link-to-entry", label: "Link to Codex Entry…" };
	};
	const rows: Row[] = [];
	const add = (r: Row, gapBefore = false): void => void rows.push(gapBefore ? { ...r, gapBefore: true } : r);

	if (c.kind === "caret") {
		add(paste);
		add({ id: "select-paragraph", label: "Select Paragraph" });
		add({ id: "select-all", label: "Select All", shortcut: "⌘A" });
		add({ id: "find", label: "Find…", shortcut: "⌘F" });
		if (c.inChapter) add(c.typewriterAvailable ? { id: "typewriter", label: "Typewriter Scrolling", checked: c.typewriterOn } : { id: "typewriter", label: "Typewriter Scrolling", checked: c.typewriterOn, disabled: true, reason: "Settings can't be changed here." }, true);
		add({ id: "special-characters", label: "Special Characters", submenu: true, ...(c.readOnly ? { disabled: true, reason: READ_ONLY } : {}) }, !c.inChapter);
		add(linkRow());
		if (c.inChapter) {
			add(c.hasPrevious ? { id: "previous-chapter", label: "Previous Chapter" } : { id: "previous-chapter", label: "Previous Chapter", disabled: true, reason: "This is the first placed chapter." }, true);
			add(c.hasNext ? { id: "next-chapter", label: "Next Chapter" } : { id: "next-chapter", label: "Next Chapter", disabled: true, reason: "This is the last placed chapter." });
			add(c.canAddChapter ? { id: "new-chapter", label: "New Chapter", shortcut: "⌘N" } : { id: "new-chapter", label: "New Chapter", shortcut: "⌘N", disabled: true, reason: "A chapter can't be added here." });
		}
	} else if (c.kind === "selection") {
		add(edits({ id: "cut", label: "Cut", shortcut: "⌘X" }));
		add({ id: "copy", label: "Copy", shortcut: "⌘C" });
		add(paste);
		add(edits({ id: "bold", label: "Bold", shortcut: "⌘B" }), true);
		add(edits({ id: "italic", label: "Italic", shortcut: "⌘I" }));
		add(linkRow(), true);
		add(c.readOnly ? { id: "new-entry", label: "New Codex Entry…", disabled: true, reason: READ_ONLY } : c.linkable ? { id: "new-entry", label: "New Codex Entry…" } : { id: "new-entry", label: "New Codex Entry…", disabled: true, reason: "The selection crosses a paragraph or touches a link, code or a comment." });
		add({ id: "word-count", label: `${c.wordsInSelection} ${c.wordsInSelection === 1 ? "word" : "words"}`, quiet: true }, true);
	} else {
		add(c.linkIsEntry ? { id: "open-entry", label: "Open Codex Entry", shortcut: "⌘↩" } : { id: "open-entry", label: "Open Codex Entry", shortcut: "⌘↩", disabled: true, reason: "This link isn't to a Codex entry." });
		add(c.linkIsEntry ? { id: "show-in-codex", label: "Show in Codex Tab" } : { id: "show-in-codex", label: "Show in Codex Tab", disabled: true, reason: "This link isn't to a Codex entry." });
		add(edits({ id: "cut", label: "Cut", shortcut: "⌘X" }), true);
		add({ id: "copy", label: "Copy", shortcut: "⌘C" });
		add(paste);
		add(edits({ id: "remove-link", label: "Remove Link" }), true);
	}
	return rows;
}

/** A shortcut in the platform's own form: ⌘ on the Mac; Ctrl+ on Windows. */
export function shortcutText(mac: string, windows: boolean): string {
	if (!windows) return mac;
	return mac.replace("⌘↩", "Ctrl+Enter").replace("⌘", "Ctrl+");
}

/** What a Cut or Copy takes when a link is clicked with nothing selected: the whole link, markup and all, so it still works pasted elsewhere. */
export function wholeLink(doc: string, link: { from: number; to: number }): string {
	return doc.slice(link.from, link.to);
}

/** Remove Link keeps the words and drops the link: `[words](target)` becomes `words`, with escaped brackets in the words restored. */
export function unlinked(linkMarkdown: string): string {
	const m = /^\[((?:\\.|[^\]\\])*)\]\(.*\)$/s.exec(linkMarkdown);
	return m ? m[1].replace(/\\([\[\]\\])/g, "$1") : linkMarkdown;
}

/** Whether a selection may become a link: inside one paragraph (no blank line) and touching nothing protected. */
export function selectionLinkable(text: string, touchesProtectedText: boolean): boolean {
	return text.trim().length > 0 && !/\n\s*\n/.test(text) && !text.includes("\n") && !touchesProtectedText;
}
