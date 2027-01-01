import { Compartment, type Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, layer, type LayerMarker, type ViewUpdate } from "@codemirror/view";
import { cyclePoints, type CycleLength } from "../../core/cyclingGuide";

/**
 * The cycling guide (Brief 23 §2, decision 178; a plain line, without the flag: Kenny, 1 January 2027), in the chapter editor only: a line under each
 * paragraph where the chapter's word count passes another multiple of the cycle length.
 *
 * It is a CodeMirror layer, drawn over the text and no part of it: it takes no height, so nothing moves when a line comes, goes or shifts; it never takes
 * a click; and the screen reader doesn't see it. Display only: the document and the selection are never touched.
 */

/** One line, across the text's own width, with its foot on the foot of the paragraph. */
class GuideLine implements LayerMarker {
	constructor(
		private readonly left: number,
		private readonly foot: number,
		private readonly width: number,
	) {}
	eq(other: GuideLine): boolean {
		return other.left === this.left && other.foot === this.foot && other.width === this.width;
	}
	draw(): HTMLElement {
		const line = document.createElement("div");
		line.className = "sf-cycling-guide-line";
		this.place(line);
		return line;
	}
	update(line: HTMLElement): boolean {
		this.place(line);
		return true;
	}
	private place(line: HTMLElement): void {
		line.style.left = `${this.left}px`;
		line.style.top = `${this.foot}px`;
		line.style.width = `${this.width}px`;
	}
}

function guide(every: CycleLength): Extension {
	const points = ViewPlugin.fromClass(
		class {
			at: number[];
			constructor(view: EditorView) {
				this.at = cyclePoints(view.state.doc.toString(), every);
			}
			update(update: ViewUpdate): void {
				if (update.docChanged) this.at = cyclePoints(update.state.doc.toString(), every);
			}
		},
	);
	return [
		points,
		layer({
			above: true,
			class: "sf-cycling-guide",
			update: (update) => update.docChanged || update.viewportChanged,
			markers(view) {
				const at = view.plugin(points)?.at ?? [];
				const box = view.scrollDOM.getBoundingClientRect();
				const text = view.contentDOM.getBoundingClientRect();
				const style = getComputedStyle(view.contentDOM);
				const before = parseFloat(style.paddingLeft);
				const left = text.left - box.left + view.scrollDOM.scrollLeft + before;
				const width = text.width - before - parseFloat(style.paddingRight);
				const top = view.documentTop - box.top + view.scrollDOM.scrollTop;
				// Only what is drawn: a paragraph away from the screen has an estimated height, and is measured when it comes near.
				return at.filter((p) => p >= view.viewport.from && p <= view.viewport.to).map((p) => new GuideLine(left, top + view.lineBlockAt(p).bottom, width));
			},
		}),
	];
}

export interface CyclingGuideControl {
	extension: Extension;
	/** Turns it on at a cycle length, or off (null). */
	set(view: EditorView, every: CycleLength | null): void;
}

export function cyclingGuide(initial: CycleLength | null): CyclingGuideControl {
	const slot = new Compartment();
	const build = (every: CycleLength | null): Extension => (every ? guide(every) : []);
	let current = initial;
	return {
		extension: slot.of(build(initial)),
		set(view, every) {
			if (every === current) return;
			current = every;
			view.dispatch({ effects: slot.reconfigure(build(every)) });
		},
	};
}
