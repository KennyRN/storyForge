import { mountDepthPanel, type DepthHooks, type DepthPanel } from "./depthPanel";
import { type ChapterScores, type Stretch } from "../../core/editingChecks";
import { el, fill } from "../kit/dom";
import { attachTooltip } from "../kit/tooltip";

/** The average words in a sentence or paragraph. */
export const average = (all: readonly Stretch[]): number => Math.round(all.reduce((n, s) => n + s.words, 0) / all.length);
const longest = (all: readonly Stretch[]): Stretch => all.reduce((a, b) => (b.words > a.words ? b : a));

/**
 * The chapter's scores, in a box of their own at the foot of the editing side's panel (Kenny, 1 January 2027): its Reading Ease
 * and its paragraph lengths (the average sentence is in Style), with Depth Check beneath them. Nothing here is marked in the chapter; the longest paragraph goes to its place.
 */
export function mountChapterScores(host: HTMLElement, goTo: (place: Stretch) => void, depthHooks: DepthHooks): { draw(scores: ChapterScores | null): void; depth: DepthPanel } {
	let scores: ChapterScores | null = null;
	const row = (label: string, value: HTMLElement): HTMLElement => el("div", { class: "sf-score" }, el("span", { class: "sf-score-name", text: label }), value);
	const ease = el("span", { class: "sf-score-value" });
	const paragraph = el("button", { class: "sf-score-value sf-score-go", text: "–", attrs: { type: "button" }, on: { click: () => scores?.paragraphs.length && goTo(longest(scores.paragraphs)) } });
	const easeRow = row("Reading Ease", ease);
	attachTooltip(easeRow, () => (scores?.ease ? `Flesch Reading Ease, out of 100: higher is easier. Rough reading age: ${scores.ease.age}.` : "Flesch Reading Ease needs 100 words."));
	attachTooltip(paragraph, "Go to the longest paragraph");
	const card = el("div", { class: "sf-score-card" }, easeRow, row("Paragraphs", paragraph));
	fill(host, card);
	const depth = mountDepthPanel(card, depthHooks);

	const draw = (now: ChapterScores | null): void => {
		scores = now;
		host.hidden = now === null;
		if (!now) return;
		ease.textContent = now.ease ? `${now.ease.score}, ${now.ease.label}` : "–";
		const { paragraphs } = now;
		paragraph.textContent = paragraphs.length ? `average ${average(paragraphs)}, up to ${longest(paragraphs).words}` : "–";
		paragraph.disabled = paragraphs.length === 0;
	};
	return { draw, depth };
}
