import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";

/** The character is typing to the session counter and the aids (never a paste), and its own undo step, so one ⌘Z takes back just it. */
export const INSERTION_EVENT = "input.type";

/** Puts `text` in at one editor's selection as typing with its own undo step (the right-click menu's special characters: the same route as the Edit menu's). */
export function insertInto(view: EditorView, text: string): void {
	const { from, to } = view.state.selection.main;
	view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: INSERTION_EVENT, annotations: isolateHistory.of("full"), scrollIntoView: true });
	view.focus();
}
