import { type ChapterScores, type Stretch } from "../../core/editingChecks";
import { el, fill } from "../kit/dom";
import { attachTooltip } from "../kit/tooltip";

const words = (n: number): string => `${n} ${n === 1 ? "word" : "words"}`;
const average = (all: readonly Stretch[]): number => Math.round(all.reduce((n, s) => n + s.words, 0) / all.length);
const longest = (all: readonly Stretch[]): Stretch => all.reduce((a, b) => (b.words > a.words ? b : a));

/**
 * The chapter's scores, in a box of their own at the foot of the editing side's panel (Kenny, 1 January 2027): its Reading Ease, its average
 * sentence and its paragraph lengths. Nothing here is marked in the chapter; the longest paragraph goes to its place.
 */
export function mountChapterScores(host: HTMLElement, goTo: (place: Stretch) => void): (scores: ChapterScores | null) => void {
	let scores: ChapterScores | null = null;
	const row = (label: string, value: HTMLElement): HTMLElement => el("div", { class: "sf-score" }, el("span", { class: "sf-score-name", text: label }), value);
	const ease = el("span", { class: "sf-score-value" });
	const sentence = el("span", { class: "sf-score-value" });
	const paragraph = el("button", { class: "sf-score-value sf-score-go", text: "–", attrs: { type: "button" }, on: { click: () => scores?.paragraphs.length && goTo(longest(scores.paragraphs)) } });
	const easeRow = row("Reading Ease", ease);
	attachTooltip(easeRow, () => (scores?.ease ? `Flesch Reading Ease, out of 100: higher is easier. Rough reading age: ${scores.ease.age}.` : "Flesch Reading Ease needs 100 words."));
	attachTooltip(paragraph, "Go to the longest paragraph");
	fill(host, el("div", { class: "sf-score-card" }, easeRow, row("Sentences", sentence), row("Paragraphs", paragraph)));

	return (now) => {
		scores = now;
		host.hidden = now === null;
		if (!now) return;
		ease.textContent = now.ease ? `${now.ease.score}, ${now.ease.label}` : "–";
		const { sentences, paragraphs } = now;
		sentence.textContent = sentences.length ? `average ${words(average(sentences))}` : "–";
		paragraph.textContent = paragraphs.length ? `average ${average(paragraphs)}, longest ${longest(paragraphs).words}` : "–";
		paragraph.disabled = paragraphs.length === 0;
	};
}
