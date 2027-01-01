import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";

/**
 * The editing side's marks: each find of the open tool, in the tool's colour and underlined. Display only, like the dressing: the effect carries no change to the
 * text, so nothing here reaches the session, the undo history or the disk. The marks move with the text until the tools set them again.
 */
export interface MarkRange {
	from: number;
	to: number;
}

const setMarks = StateEffect.define<{ ranges: readonly MarkRange[]; tool: string }>();
/** `tool` picks the colour (storyForge's context.css). */
const mark = (tool: string): Decoration => Decoration.mark({ class: "sf-edit-mark", attributes: { "data-edit-tool": tool } });

export const editMarks = StateField.define<DecorationSet>({
	create: () => Decoration.none,
	update(marks, tr) {
		let next = marks.map(tr.changes);
		for (const e of tr.effects) if (e.is(setMarks)) next = Decoration.set(e.value.ranges.map((r) => mark(e.value.tool).range(r.from, r.to)), true);
		return next;
	},
	provide: (field) => EditorView.decorations.from(field),
});

const within = (view: EditorView, ranges: readonly MarkRange[]): MarkRange[] => ranges.filter((r) => r.from >= 0 && r.from < r.to && r.to <= view.state.doc.length);

export function showMarks(view: EditorView, ranges: readonly MarkRange[], tool: string): void {
	if (ranges.length === 0 && view.state.field(editMarks).size === 0) return;
	view.dispatch({ effects: setMarks.of({ ranges: within(view, ranges), tool }) });
}

/** Selects a place in the text, brings it to the middle of the pane and gives the text the focus. */
export function goTo(view: EditorView, range: MarkRange): void {
	if (within(view, [range]).length === 0) return;
	view.dispatch({ selection: { anchor: range.from, head: range.to }, effects: EditorView.scrollIntoView(range.from, { y: "center" }) });
	view.focus();
}
