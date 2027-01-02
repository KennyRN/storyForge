import type { ChapterScores } from "../../core/editingChecks";
import { el, fill } from "../kit/dom";
import { attachTooltip } from "../kit/tooltip";

/**
 * The chapter's score, in a box of its own at the foot of the editing side's panel (Kenny, 1 January 2027): its Reading Ease. The lengths of its
 * sentences and paragraphs, and Depth Check, are in Style (Kenny, 2 January 2027).
 */
export function mountChapterScores(host: HTMLElement): (scores: ChapterScores | null) => void {
	let scores: ChapterScores | null = null;
	const ease = el("span", { class: "sf-score-value" });
	const row = el("div", { class: "sf-score" }, el("span", { class: "sf-score-name", text: "Reading Ease" }), ease);
	attachTooltip(row, () => (scores?.ease ? `Flesch Reading Ease, out of 100: higher is easier. Rough reading age: ${scores.ease.age}.` : "Flesch Reading Ease needs 100 words."));
	fill(host, el("div", { class: "sf-score-card" }, row));
	return (now) => {
		scores = now;
		host.hidden = now === null;
		ease.textContent = now?.ease ? `${now.ease.score}, ${now.ease.label}` : "–";
	};
}
