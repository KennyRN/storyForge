/**
 * The right-click menu's decisions (Brief 28): which of the three menus opens for a click, and which rows it has and which are greyed.
 * Pure and DOM-free, so each rule has a unit test. `contextMenu.ts` draws the rows and runs them.
 * An app adds rows of its own (storyForge: its Codex and chapters) at the one place each menu has for them.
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

/** The rows both apps have. */
export type TextRowId = "paste" | "select-paragraph" | "select-all" | "find" | "typewriter" | "special-characters" | "cut" | "copy" | "bold" | "italic" | "word-count" | "remove-link";

export interface Row {
	id: string;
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

export interface TextRowContext {
	kind: MenuKind;
	readOnly: boolean;
	/** Typewriter scrolling in this editor; null where it has none. */
	typewriter: { on: boolean; available: boolean } | null;
	wordsInSelection: number;
	/** Paste from a page-drawn menu may need a prompt; when it can't be offered the row is greyed with a way to do it. */
	pasteWorks: boolean;
}

export const PASTE_REASON = "Press the paste key: the menu can't read the clipboard without asking each time.";

export const READ_ONLY = "This text is read-only.";

/** The rows of a menu, in Kenny's order, with the gaps and the greyed rows, and the app's own where they belong: last with nothing selected, before the word count of a selection, first on a link. Greyed, never hidden. */
export function textMenuRows(c: TextRowContext, own: readonly Row[] = []): Row[] {
	const edits = (r: Row): Row => (c.readOnly ? { ...r, disabled: true, reason: READ_ONLY } : r);
	const paste: Row = { id: "paste", label: "Paste", shortcut: "⌘V", ...(c.readOnly ? { disabled: true, reason: READ_ONLY } : c.pasteWorks ? {} : { disabled: true, reason: PASTE_REASON }) };
	const group = (rows: readonly Row[]): Row[] => rows.map((r, i) => (i === 0 ? { ...r, gapBefore: true } : r));
	const cutCopyPaste = [edits({ id: "cut", label: "Cut", shortcut: "⌘X" }), { id: "copy", label: "Copy", shortcut: "⌘C" }, paste];
	if (c.kind === "caret") {
		const { typewriter: tw } = c;
		return [
			paste,
			{ id: "select-paragraph", label: "Select Paragraph" },
			{ id: "select-all", label: "Select All", shortcut: "⌘A" },
			{ id: "find", label: "Find…", shortcut: "⌘F" },
			...group([
				...(tw ? [{ id: "typewriter", label: "Typewriter Scrolling", checked: tw.on, ...(tw.available ? {} : { disabled: true, reason: "Settings can't be changed here." }) }] : []),
				edits({ id: "special-characters", label: "Special Characters", submenu: true }),
			]),
			...group(own),
		];
	}
	if (c.kind === "selection") {
		const n = c.wordsInSelection;
		return [...cutCopyPaste, ...group([edits({ id: "bold", label: "Bold", shortcut: "⌘B" }), edits({ id: "italic", label: "Italic", shortcut: "⌘I" })]), ...group(own), { id: "word-count", label: `${n} ${n === 1 ? "word" : "words"}`, quiet: true, gapBefore: true }];
	}
	return [...own, ...(own.length ? group(cutCopyPaste) : cutCopyPaste), { ...edits({ id: "remove-link", label: "Remove Link" }), gapBefore: true }];
}

/** Why a link can't be made from a selection (`selectionLinkable`). */
export const CROSSES = "The selection crosses a paragraph or touches a link, code or a comment.";

/** Whether a selection may become a link: inside one paragraph (no blank line) and touching nothing protected. */
export function selectionLinkable(text: string, touchesProtectedText: boolean): boolean {
	return text.trim().length > 0 && !/\n\s*\n/.test(text) && !text.includes("\n") && !touchesProtectedText;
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
