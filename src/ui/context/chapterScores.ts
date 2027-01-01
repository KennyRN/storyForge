import { ALIKE_RUN, type ChapterScores, type Stretch } from "../../core/editingChecks";
import { el, fill } from "../kit/dom";
import { attachTooltip } from "../kit/tooltip";

const NS = "http://www.w3.org/2000/svg";
const words = (n: number): string => `${n} ${n === 1 ? "word" : "words"}`;
const average = (all: readonly Stretch[]): number => Math.round(all.reduce((n, s) => n + s.words, 0) / all.length);
const longest = (all: readonly Stretch[]): Stretch => all.reduce((a, b) => (b.words > a.words ? b : a));

/**
 * The chapter's scores, in a box of their own at the foot of the editing side's panel (Kenny, 1 January 2027): its Reading Ease, its sentence
 * lengths as a strip of lines, and its paragraph lengths. Nothing here is marked in the chapter; a line, or the longest paragraph, goes to its place.
 */
export function mountChapterScores(host: HTMLElement, goTo: (place: Stretch) => void): (scores: ChapterScores | null) => void {
	let scores: ChapterScores | null = null;
	const row = (label: string, value: HTMLElement): HTMLElement => el("div", { class: "sf-score" }, el("span", { class: "sf-score-name", text: label }), value);
	const ease = el("span", { class: "sf-score-value" });
	const sentence = el("span", { class: "sf-score-value" });
	const paragraph = el("button", { class: "sf-score-value sf-score-go", text: "–", attrs: { type: "button" }, on: { click: () => scores?.paragraphs.length && goTo(longest(scores.paragraphs)) } });
	const strip = document.createElementNS(NS, "svg");
	strip.setAttribute("class", "sf-score-strip");
	strip.setAttribute("role", "img");
	strip.setAttribute("preserveAspectRatio", "none");
	const easeRow = row("Reading Ease", ease);
	attachTooltip(easeRow, () => (scores?.ease ? `Flesch Reading Ease, out of 100: higher is easier. Rough reading age: ${scores.ease.age}.` : "Flesch Reading Ease needs 100 words."));
	attachTooltip(paragraph, "Go to the longest paragraph");
	const key = el("p", { class: "sf-editing-hint", text: `Blue: ${ALIKE_RUN} or more alike in a row` });
	fill(host, el("div", { class: "sf-score-card" }, easeRow, row("Sentences", sentence), strip, key, row("Paragraphs", paragraph)));

	const sentenceAt = (e: MouseEvent): Stretch | undefined => {
		const box = strip.getBoundingClientRect();
		return scores?.sentences[Math.floor(((e.clientX - box.left) / box.width) * scores.sentences.length)];
	};
	const sayAverage = (): void => void (sentence.textContent = scores?.sentences.length ? `average ${words(average(scores.sentences))}` : "–");
	strip.addEventListener("pointermove", (e) => {
		const s = sentenceAt(e);
		if (s) sentence.textContent = words(s.words);
	});
	strip.addEventListener("pointerleave", sayAverage);
	strip.addEventListener("click", (e) => {
		const s = sentenceAt(e);
		if (s) goTo(s);
	});

	return (now) => {
		scores = now;
		host.hidden = now === null;
		if (!now) return;
		ease.textContent = now.ease ? `${now.ease.score}, ${now.ease.label}` : "–";
		const { sentences, paragraphs } = now;
		sayAverage();
		paragraph.textContent = paragraphs.length ? `average ${average(paragraphs)}, longest ${longest(paragraphs).words}` : "–";
		paragraph.disabled = paragraphs.length === 0;
		const most = sentences.length ? longest(sentences).words : 1;
		strip.setAttribute("viewBox", `0 0 ${Math.max(1, sentences.length)} ${most}`);
		strip.setAttribute("aria-label", sentences.length ? `${sentences.length} sentences, the longest ${words(most)}; ${sentences.filter((s) => s.alike).length} in runs of much the same length` : "No sentences");
		// Two paths, not one shape for each sentence: a long chapter has hundreds.
		const bars = (alike: boolean): SVGPathElement => {
			const path = document.createElementNS(NS, "path");
			path.setAttribute("class", alike ? "is-alike" : "");
			path.setAttribute("d", sentences.map((s, i) => (!!s.alike === alike ? `M${i} ${most}v${-s.words}h.7v${s.words}z` : "")).join(""));
			return path;
		};
		strip.replaceChildren(bars(false), bars(true));
	};
}
