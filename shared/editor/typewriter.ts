import { Compartment, type Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

/** Where the caret's line is held. */
export type TypewriterLine = "middle" | "third";

/**
 * Typewriter scrolling (Brief 23 §1, decision 178), in the chapter editor only: the caret's line is held at a set height in the box while
 * the author writes or moves the caret from the keyboard. Display only: it scrolls, and never touches the text or the selection.
 *
 * **What moves the text** is exactly what CodeMirror itself scrolls for: `scrollHandler` is called when a transaction asks for its position
 * to be brought into view (typing, deleting, pasting, undo, the caret keys, find, an inserted character or link). A click, a drag, a drop,
 * a reload from disk and a change of layout never ask, so they never move it, and wheel and trackpad scrolling stay free.
 */

/** How far down the box the middle of the caret's line is held. */
const HEIGHT: Record<TypewriterLine, number> = { middle: 1 / 2, third: 1 / 3 };
/** The glide, in milliseconds; none under reduced motion. */
export const GLIDE_MS = 120;

/** Where the box scrolls to so that `caret` (the line's middle, from the top of the content) sits at the set height: never above the chapter's start, never past its end. */
export function heldScroll(caret: number, box: number, height: number, max: number): number {
	return Math.round(Math.max(0, Math.min(max, caret - box * height)));
}

/** Where a glide starts: where the box is now, or the nearest place that already shows the caret's whole line, so the caret is never off screen. */
export function glideStart(scroll: number, caret: number, line: number, box: number): number {
	if (box <= line) return scroll;
	return Math.max(caret + line / 2 - box, Math.min(caret - line / 2, scroll));
}

const reducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The caret's line and the box, as they are on the page now; null when the line isn't drawn. */
interface Measured {
	caret: number;
	line: number;
	scroll: number;
	box: number;
	max: number;
}

function hold(height: number): Extension {
	const plugin = ViewPlugin.fromClass(
		class {
			private frame = 0;
			/** Which glide is the current one: measuring can carry out a newer request, and the older glide must then let go. */
			private run = 0;
			private head = 0;
			private assoc: -1 | 1 = 1;
			private room = -1;

			constructor(private readonly view: EditorView) {
				this.measureRoom();
			}

			update(update: ViewUpdate): void {
				if (update.geometryChanged) this.measureRoom();
				if (update.docChanged) this.head = update.changes.mapPos(this.head, 1);
			}

			/** The space under the last line, so that it can rise to the set height (editor.css never makes it less than the ordinary space). */
			private measureRoom(): void {
				this.view.requestMeasure({
					key: this,
					read: (view) => Math.ceil(view.scrollDOM.clientHeight * (1 - height)),
					write: (room, view) => {
						if (room === this.room || room === 0) return; // 0: the box is hidden
						this.room = room;
						view.dom.style.setProperty("--typewriter-room", `${room}px`);
						view.requestMeasure();
					},
				});
			}

			/** CodeMirror wants this position in view. It is called in the middle of an update, so the caret itself is measured just after. */
			bring(head: number, assoc: number): void {
				this.stop();
				this.head = head;
				this.assoc = assoc < 0 ? -1 : 1;
				const { scrollDOM } = this.view;
				const block = this.view.lineBlockAt(head);
				const from = scrollDOM.scrollTop;
				// A paragraph right off the screen (the end of the chapter, a find match) may not be drawn: go near it first, by CodeMirror's own estimate.
				const top = block.top + this.view.documentPadding.top;
				if (top + block.height < from || top > from + scrollDOM.clientHeight) {
					const within = block.length ? (block.height * (head - block.from)) / block.length : 0;
					scrollDOM.scrollTop = top + within - scrollDOM.clientHeight * height;
				}
				this.settle(3);
			}

			private settle(tries: number): void {
				this.view.requestMeasure({
					key: this.settleKey,
					read: () => this.measure(),
					write: (m) => {
						if (m) this.glide(m);
						else if (tries > 0) this.settle(tries - 1);
					},
				});
			}
			private readonly settleKey = {};

			private measure(): Measured | null {
				const at = this.view.coordsAtPos(Math.min(this.head, this.view.state.doc.length), this.assoc);
				if (!at) return null;
				const { scrollDOM } = this.view;
				const scroll = scrollDOM.scrollTop;
				return { caret: (at.top + at.bottom) / 2 - scrollDOM.getBoundingClientRect().top + scroll, line: Math.max(at.bottom - at.top, this.view.defaultLineHeight), scroll, box: scrollDOM.clientHeight, max: scrollDOM.scrollHeight - scrollDOM.clientHeight };
			}

			private glide(m: Measured): void {
				this.stop();
				const { scrollDOM } = this.view;
				const target = heldScroll(m.caret, m.box, height, m.max);
				if (reducedMotion()) return void (scrollDOM.scrollTop = target);
				const from = glideStart(m.scroll, m.caret, m.line, m.box);
				if (from !== m.scroll) scrollDOM.scrollTop = from;
				if (Math.abs(target - from) < 1) return void (scrollDOM.scrollTop = target);
				const run = this.run;
				const began = performance.now();
				const step = (now: number): void => {
					// The place is measured again each frame: a line drawn for the first time can turn out taller than was estimated.
					const live = this.measure();
					if (run !== this.run) return;
					const to = live ? heldScroll(live.caret, live.box, height, live.max) : target;
					const t = Math.min(1, Math.max(0, (now - began) / GLIDE_MS));
					scrollDOM.scrollTop = to - (target - from) * (1 - t) ** 3;
					this.frame = t < 1 ? requestAnimationFrame(step) : 0;
				};
				this.frame = requestAnimationFrame(step);
			}

			/** The author's own hand on the page (a wheel, a press) ends a glide where it is. */
			stop(): void {
				if (this.frame) cancelAnimationFrame(this.frame);
				this.frame = 0;
				this.run++;
			}

			destroy(): void {
				this.stop();
				this.view.dom.style.removeProperty("--typewriter-room");
			}
		},
		{
			eventObservers: {
				wheel() {
					this.stop();
				},
				touchstart() {
					this.stop();
				},
				mousedown() {
					this.stop();
				},
			},
		},
	);
	return [
		plugin,
		EditorView.editorAttributes.of({ class: "sf-typewriter" }),
		EditorView.scrollHandler.of((view, range) => {
			const held = view.plugin(plugin);
			if (!held) return false;
			held.bring(range.head, range.assoc || (range.head > range.anchor ? -1 : 1));
			return true;
		}),
	];
}

export interface TypewriterControl {
	extension: Extension;
	/** Turns it on at a height, or off (null). Nothing moves until the next keystroke. */
	set(view: EditorView, line: TypewriterLine | null): void;
}

export function typewriter(initial: TypewriterLine | null): TypewriterControl {
	const slot = new Compartment();
	const build = (line: TypewriterLine | null): Extension => (line ? hold(HEIGHT[line]) : []);
	let current = initial;
	return {
		extension: slot.of(build(initial)),
		set(view, line) {
			if (line === current) return;
			current = line;
			view.dispatch({ effects: slot.reconfigure(build(line)) });
		},
	};
}
