import { EditorView } from "@codemirror/view";
import { isolateHistory } from "@codemirror/commands";

/** A click on a task's box ticks it, or takes the tick out: one change of one character, and one step of undo. The caret stays where it is. */
export const tasks = EditorView.domEventHandlers({
	mousedown(event, view) {
		const box = event.target instanceof Element ? event.target.closest(".sf-glyph-task-open, .sf-glyph-task-done") : null;
		if (!box || event.button !== 0 || view.state.readOnly) return false;
		const at = view.posAtDOM(box);
		const marker = /^\[([ xX])\]$/.exec(view.state.sliceDoc(at, at + 3));
		if (!marker) return false;
		event.preventDefault();
		view.dispatch({ changes: { from: at + 1, to: at + 2, insert: marker[1] === " " ? "x" : " " }, userEvent: "input.tick", annotations: isolateHistory.of("full") });
		return true;
	},
});
