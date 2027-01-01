import { type ChapterScores, type Stretch } from "../../core/editingChecks";
import { el, fill } from "../kit/dom";
import { attachTooltip } from "../kit/tooltip";

const NS = "http://www.w3.org/2000/svg";
const words = (n: number): string => `${n} ${n === 1 ? "word" : "words"}`;
const average = (all: readonly Stretch[]): number => Math.round(all.reduce((n, s) => n + s.words, 0) / all.length);
/** The heat map's steps: a sentence of up to this many words has this colour (the word count history's own, palest first). */
const STEPS = [
	{ to: 7, label: "1–7", colour: "a" },
	{ to: 15, label: "8–15", colour: "b" },
	{ to: 25, label: "16–25", colour: "c" },
	{ to: Infinity, label: "26+", colour: "d" },
] as const;
/** The heat map's height is fixed, so the box never changes size: the squares shrink to fit a long chapter. */
const MAP_HEIGHT = 60;
const BIGGEST = 12;
const longest = (all: readonly Stretch[]): Stretch => all.reduce((a, b) => (b.words > a.words ? b : a));

/**
 * The chapter's scores, in a box of their own at the foot of the editing side's panel (Kenny, 1 January 2027): its Reading Ease, its sentence
 * lengths as a heat map (a square for each sentence, in reading order, brighter the longer it is), and its paragraph lengths. Nothing here is
 * marked in the chapter; the longest paragraph goes to its place.
 */
export function mountChapterScores(host: HTMLElement, goTo: (place: Stretch) => void): (scores: ChapterScores | null) => void {
	let scores: ChapterScores | null = null;
	const row = (label: string, value: HTMLElement): HTMLElement => el("div", { class: "sf-score" }, el("span", { class: "sf-score-name", text: label }), value);
	const ease = el("span", { class: "sf-score-value" });
	const sentence = el("span", { class: "sf-score-value" });
	const paragraph = el("button", { class: "sf-score-value sf-score-go", text: "–", attrs: { type: "button" }, on: { click: () => scores?.paragraphs.length && goTo(longest(scores.paragraphs)) } });
	const map = document.createElementNS(NS, "svg");
	map.setAttribute("class", "sf-score-map");
	map.setAttribute("role", "img");
	const easeRow = row("Reading Ease", ease);
	attachTooltip(easeRow, () => (scores?.ease ? `Flesch Reading Ease, out of 100: higher is easier. Rough reading age: ${scores.ease.age}.` : "Flesch Reading Ease needs 100 words."));
	attachTooltip(paragraph, "Go to the longest paragraph");
	const key = el("div", { class: "sf-score-key", attrs: { "aria-hidden": "true" } }, ...STEPS.map((s) => el("span", { dataset: { heat: s.colour }, text: s.label })));
	fill(host, el("div", { class: "sf-score-card" }, easeRow, row("Sentences", sentence), map, key, row("Paragraphs", paragraph)));

	/** The side of one square and its gap, and how many go in a row: the biggest squares that fit them all. */
	let cell = BIGGEST;
	let columns = 1;
	const drawMap = (): void => {
		const sentences = scores?.sentences ?? [];
		const width = map.clientWidth;
		if (!width) return;
		for (cell = BIGGEST; cell > 2; cell -= 0.5) if (Math.ceil(sentences.length / Math.floor(width / cell)) * cell <= MAP_HEIGHT) break;
		columns = Math.floor(width / cell);
		const side = cell * 0.82;
		// One path for each colour, not one shape for each sentence: a long chapter has hundreds.
		const paths = new Map(STEPS.map((s) => [s, ""]));
		for (const [i, s] of sentences.entries()) {
			const step = STEPS.find((t) => s.words <= t.to)!;
			paths.set(step, `${paths.get(step)}M${(i % columns) * cell} ${Math.floor(i / columns) * cell}h${side}v${side}h${-side}z`);
		}
		map.replaceChildren(
			...[...paths].map(([step, d]) => {
				const path = document.createElementNS(NS, "path");
				path.dataset.heat = step.colour;
				path.setAttribute("d", d);
				return path;
			}),
		);
	};
	new ResizeObserver(drawMap).observe(map); // the panel's width can be dragged
	const sayAverage = (): void => void (sentence.textContent = scores?.sentences.length ? `average ${words(average(scores.sentences))}` : "–");
	map.addEventListener("pointermove", (e) => {
		const box = map.getBoundingClientRect();
		const column = Math.floor((e.clientX - box.left) / cell);
		const s = column < columns ? scores?.sentences[Math.floor((e.clientY - box.top) / cell) * columns + column] : undefined;
		if (s) sentence.textContent = words(s.words);
		else sayAverage();
	});
	map.addEventListener("pointerleave", sayAverage);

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
		map.setAttribute("aria-label", sentences.length ? `${sentences.length} sentences, the longest ${words(most)}; ${sentences.filter((s) => s.alike).length} in runs of much the same length` : "No sentences");
		drawMap();
	};
}
