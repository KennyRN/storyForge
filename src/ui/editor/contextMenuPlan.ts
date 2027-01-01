import { PASTE_REASON, READ_ONLY, shortcutText, textMenuRows, unlinked, whichMenu, wholeLink, type MenuKind, type Row } from "../../../shared/editor/contextMenuPlan";

/** storyForge's own rows in the right-click menu (Brief 28): the chapter's neighbours and the Codex. The rest, and the menus' rules, are the shared editor's. Pure and DOM-free. */
export { PASTE_REASON, shortcutText, unlinked, whichMenu, wholeLink };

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

const CROSSES = "The selection crosses a paragraph or touches a link, code or a comment.";

/** The app's own rows of a menu. Greyed, never hidden. */
export function ownRows(c: Omit<RowContext, "typewriterOn" | "typewriterAvailable" | "wordsInSelection" | "pasteWorks">): Row[] {
	const unless = (reason: string | null, r: Row): Row => (reason === null ? r : { ...r, disabled: true, reason });
	if (c.kind === "caret")
		return c.inChapter
			? [
					unless(c.hasPrevious ? null : "This is the first placed chapter.", { id: "previous-chapter", label: "Previous Chapter" }),
					unless(c.hasNext ? null : "This is the last placed chapter.", { id: "next-chapter", label: "Next Chapter" }),
					unless(c.canAddChapter ? null : "A chapter can't be added here.", { id: "new-chapter", label: "New Chapter", shortcut: "⌘N" }),
				]
			: [];
	if (c.kind === "selection") {
		const why = c.readOnly ? READ_ONLY : c.linkable ? null : CROSSES;
		return [unless(c.readOnly || c.hasEntries ? why : "The Codex has no entries yet.", { id: "link-to-entry", label: "Link to Codex Entry…" }), unless(why, { id: "new-entry", label: "New Codex Entry…" })];
	}
	const notEntry = c.linkIsEntry ? null : "This link isn't to a Codex entry.";
	return [unless(notEntry, { id: "open-entry", label: "Open Codex Entry", shortcut: "⌘↩" }), unless(notEntry, { id: "show-in-codex", label: "Show in Codex Tab" })];
}

/** The whole menu, as the author sees it. */
export function menuRows(c: RowContext): Row[] {
	return textMenuRows({ kind: c.kind, readOnly: c.readOnly, typewriter: c.inChapter ? { on: c.typewriterOn, available: c.typewriterAvailable } : null, wordsInSelection: c.wordsInSelection, pasteWorks: c.pasteWorks }, ownRows(c));
}

/** Whether a selection may become a link: inside one paragraph (no blank line) and touching nothing protected. */
export function selectionLinkable(text: string, touchesProtectedText: boolean): boolean {
	return text.trim().length > 0 && !/\n\s*\n/.test(text) && !text.includes("\n") && !touchesProtectedText;
}
