import type { Tree } from "@lezer/common";
import { markdownParser } from "../../shared/editor/markdownTree";
import { protectedRangesFromTree } from "../../shared/editor/typing/protectedText";
import { depthCheck, type DepthReport } from "../../shared/checking/depth";
import { homophoneNote } from "../../shared/checking/homophones";
import { CLICHE_PHRASES, shorterFor, WORDY_PHRASES } from "../../shared/checking/phrases";
import { readingEase, type ReadingEase } from "../../shared/checking/readingEase";
import { touches, type CheckReport, type HelperFind, type Span } from "../../shared/checking/report";
import { speechRanges } from "../../shared/checking/speech";
import { tenseSlips, type NarrationTense } from "../../shared/checking/tenses";
import { countWordsInLine } from "./wordCount";

/**
 * The editing side's light-touch checks: pure functions over a chapter's text that say where to look, and nothing more. They change nothing and
 * judge nothing; each find is a place in the text. Headings, code, comments, link targets and the rest of the text the typing aids leave alone are
 * passed over. The word lists are English with British spellings first.
 */
export type EditingCheckId = HelperCheckId | OwnCheckId;
/** The checks worked out from what the checking helper (Harper, docs/checker.md) says about the text. */
export type HelperCheckId = "spelling" | "grammar" | "tenses" | "passives";
/** The checks worked out here, from the words alone. */
export type OwnCheckId = "homophones" | "repeats" | "fillers" | "filters" | "adverbs" | "openings" | "wordy" | "cliches" | "long";

export type StyleGroup = "sentences" | "paragraphs" | "words" | "phrases";
export interface EditingCheck {
	id: EditingCheckId;
	label: string;
	hint: string;
	/** Needs the checking helper's answer. */
	helper?: true;
	/** One of the matters of taste kept together under Style, and its group there (Kenny, 1 January 2027). */
	style?: StyleGroup;
}
/** The tool that holds the style checks. */
export const STYLE = { id: "style", label: "Style", hint: "Matters of taste, not mistakes. Open one to mark it in the chapter." } as const;
/** Style's groups, in order; its checks are in this order in EDITING_CHECKS too. The average length is said beside the first two, each with a row that shows the longest; the second has no checks of its own. */
export const STYLE_GROUPS: readonly { id: StyleGroup; label: string }[] = [
	{ id: "sentences", label: "Sentences" },
	{ id: "paragraphs", label: "Paragraphs" },
	{ id: "words", label: "Words" },
	{ id: "phrases", label: "Phrases" },
];

/** Another use of a word within this many words is a repeat. */
export const REPEAT_WINDOW = 40;
/** A sentence of this many words or more is a long one. */
export const LONG_SENTENCE = 40;
/** This many sentences in a row that begin with one word are pointed at. */
export const OPENINGS_RUN = 3;

export const EDITING_CHECKS: readonly EditingCheck[] = [
	{ id: "spelling", label: "Spelling", hint: "Words that may be misspelt. Codex names and your word list count as correct.", helper: true },
	{ id: "grammar", label: "Grammar", hint: "Wrong verb forms, mixed-up words, and the same word twice in a row.", helper: true },
	{ id: "tenses", label: "Tenses", hint: "Verbs outside the story’s tense. Speech, and thoughts in italics, are left out.", helper: true },
	{ id: "homophones", label: "Homophones", hint: "Words that sound or look like another, with what each one means. Most will be right." },
	{ id: "long", label: "Long sentences", hint: `Sentences of ${LONG_SENTENCE} words or more.`, style: "sentences" },
	{ id: "openings", label: "Sentence openings", hint: `${OPENINGS_RUN} or more sentences in a row that begin with the same word. Speech is left out.`, style: "sentences" },
	{ id: "passives", label: "Passive sentences", hint: "Something is done to someone. Often right, sometimes weaker.", helper: true, style: "sentences" },
	{ id: "repeats", label: "Repeated words", hint: `The same word again within ${REPEAT_WINDOW} words. Common words and Codex names are left out.`, style: "words" },
	{ id: "fillers", label: "Filler words", hint: "Words a sentence can often do without.", style: "words" },
	{ id: "filters", label: "Filter words", hint: "Words that put a character between the reader and what happens.", style: "words" },
	{ id: "adverbs", label: "Adverbs", hint: "Words ending in -ly. A stronger verb may do.", style: "words" },
	{ id: "wordy", label: "Wordy phrases", hint: "Phrases with a shorter way to say them.", style: "phrases" },
	{ id: "cliches", label: "Clichés", hint: "Phrases readers have met many times.", style: "phrases" },
];

/** A place in the text, `[from, to)`; `words` is a long sentence's length. */
export interface EditingFind {
	from: number;
	to: number;
	words?: number;
	/** What to know about it: corrections, or what a word means. Shown under the words. */
	note?: string;
}
/** `doubled` words are found here and listed under Grammar (`withDoubled`). */
export type EditingFinds = Record<OwnCheckId | "doubled", EditingFind[]>;
export type HelperFinds = Record<HelperCheckId, EditingFind[]>;

const list = (words: string): ReadonlySet<string> => new Set(words.trim().split(/\s+/));

const FILLERS = list("just really very quite rather somewhat actually basically literally simply totally completely absolutely definitely certainly suddenly slightly almost");
const FILLER_PHRASES = /(?<![\p{L}\p{N}])(?:sort of|kind of|a bit|(?:began|begun|started) to)(?![\p{L}\p{N}])/giu;
const FILTERS = list("saw heard felt noticed watched realised realized seemed wondered thought knew decided smelled smelt sensed observed");
const FILTER_PHRASES = /(?<![\p{L}\p{N}])could (?:see|hear|feel|smell|taste)(?![\p{L}\p{N}])/giu;
/** Words ending in -ly that aren't adverbs, or are never worth pointing at. */
const NOT_ADVERBS = list(`
	ally anomaly apply assembly belly bully butterfly chilly comply costly cowardly curly daily deadly dolly doily early elderly family fatherly folly friendly ghastly ghostly gully
	heavenly hilly holly holy homely imply jelly jolly kingly leisurely likely lily lively lonely lovely lowly manly melancholy misapply monopoly monthly motherly multiply nightly only
	orderly pearly ply prickly princely quarterly rally rely reply saintly sally scholarly shapely sickly silly sly smelly surly supply tally timely treacly ugly unfriendly unholy
	unlikely unruly unsightly weekly wily womanly woolly worldly wrinkly wobbly bubbly crinkly cuddly gravelly grizzly yearly dragonfly firefly gadfly mayfly stately sprightly steely
	hourly brotherly sisterly neighbourly neighborly otherworldly ungainly burly portly comely goodly beastly measly paly spindly squiggly tingly bristly bodily
`);
/** Words too ordinary for a repeat of them to be worth pointing at. */
const COMMON = list(`
	about above after again against almost along already also although always among another anything around away back because been before behind being below beneath beside between
	both came can't come could couldn't didn't does doesn't doing don't done down each either else enough even ever every everything from gave give goes going gone hadn't hasn't have
	haven't having here hers herself himself into isn't it's itself just knew know less like made make many might more most much must myself near never next nothing once only onto other
	others over perhaps quite rather said same says shall she'd she'll she's should shouldn't since some someone something somewhere still such take than that that's their theirs them
	themselves then there there's these they they'd they'll they're they've this those though through till together told took toward towards under until upon very wasn't well went were
	weren't what what's when where which while who's whom whose will with within without won't would wouldn't you'd you'll you're you've your yours yourself asked didn i'll i've i'm he'd he'll he's we'll we're we've
`);

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;
const ONLY_SPACE = /^[ \t*_~]+$/; // between doubled words, emphasis markers count as nothing
const SENTENCE_START = /(?:^|[\n“‘"(]|[.!?…]["'”’)*_]*\s+)[*_]*$/u;
const TITLES = /(?:^|[^\p{L}])(?:Mr|Mrs|Ms|Dr|St|Prof|Rev|Capt|Sgt|Lt)\.$/u;
/** A sentence's end: its marks and closing quotes, then a space, then what can start another (never a lower-case word, so `“Stop!” he said.` is one sentence). */
const SENTENCE_END = /[.!?…]+["'”’)*_]*(?=\s+["'“‘(*_—–]*[\p{Lu}\p{N}])/gu;

const fold = (word: string): string => word.toLowerCase().replace(/’/g, "'");
const stem = (word: string): string => fold(word).replace(/'s$/, "");

/** What every check passes over: headings, code, comments, link targets and the rest of the protected text, in order. */
function passedOver(text: string, tree: Tree): Span[] {
	const skip: [number, number][] = protectedRangesFromTree(tree, (a, b) => text.slice(a, b)).map(([a, b]) => [a, b]);
	tree.iterate({
		enter(node) {
			if (!/^(?:ATX|Setext)Heading\d$/.test(node.name)) return undefined;
			skip.push([node.from, node.to]);
			return false;
		},
	});
	skip.sort((a, b) => a[0] - b[0]);
	return skip;
}

/** The text with everything the checks pass over blanked out, character for character, so places in it are places in the text. */
function readable(text: string, tree: Tree): string {
	let out = "";
	let at = 0;
	for (const [from, to] of passedOver(text, tree)) {
		if (to <= at) continue;
		const start = Math.max(from, at);
		out += text.slice(at, start) + text.slice(start, to).replace(/[^\n]/g, "\0"); // not a space: words either side of it aren't neighbours
		at = to;
	}
	return out + text.slice(at);
}

/** A sentence or a paragraph, `[from, to)`, and its words. */
export interface Stretch {
	from: number;
	to: number;
	words: number;
}
/** What is said of the whole chapter, in the box below the tools (Kenny, 1 January 2027). Headings, code and the rest of what the checks pass over aren't counted. */
export interface ChapterScores {
	ease: ReadingEase | null;
	sentences: Stretch[];
	paragraphs: Stretch[];
}

/** The sentences and the paragraphs that hold any words. A paragraph is a line, and a sentence never runs past one. */
function divide(body: string): { sentences: Stretch[]; paragraphs: Stretch[] } {
	const sentences: Stretch[] = [];
	const paragraphs: Stretch[] = [];
	for (let lineFrom = 0; lineFrom <= body.length; ) {
		const end = body.indexOf("\n", lineFrom);
		const lineTo = end === -1 ? body.length : end;
		const line = body.slice(lineFrom, lineTo);
		const add = (to: Stretch[], a: number, b: number): void => {
			const words = countWordsInLine(line.slice(a, b));
			if (words > 0) to.push({ from: lineFrom + a + /^\s*/.exec(line.slice(a, b))![0].length, to: lineFrom + b, words });
		};
		const last = line.trimEnd().length;
		let start = 0;
		for (const m of line.matchAll(SENTENCE_END)) {
			if (TITLES.test(line.slice(Math.max(0, m.index - 6), m.index + 1))) continue;
			add(sentences, start, m.index + m[0].length);
			start = m.index + m[0].length;
		}
		add(sentences, start, last);
		add(paragraphs, 0, last);
		lineFrom = lineTo + 1;
	}
	return { sentences, paragraphs };
}

function repeatedOpenings(body: string, sentences: readonly Stretch[], speech: readonly Span[]): EditingFind[] {
	const out: EditingFind[] = [];
	let run: EditingFind[] = [];
	let word = "";
	const close = (): void => {
		if (run.length >= OPENINGS_RUN) out.push(...run.map((f) => ({ ...f, note: `${run.length} in a row` })));
		run = [];
	};
	for (const s of sentences) {
		const m = touches(speech, s.from, s.to) ? null : /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/u.exec(body.slice(s.from, s.to));
		const first = m ? fold(m[0]) : "";
		if (!m || first !== word) close();
		word = first;
		if (m) run.push({ from: s.from + m.index, to: s.from + m.index + m[0].length });
	}
	close();
	return out;
}

/** Runs the checks that need no helper. `names` are the project's own names (Codex titles, aliases, the word list), whose words are never repeats or adverbs. */
export const runEditingChecks = (text: string, names: Iterable<string> = []): EditingFinds => examineChapter(text, names).finds;

/** The same checks, with the chapter's scores. */
export function examineChapter(text: string, names: Iterable<string> = [], tree: Tree = markdownParser.parse(text)): { finds: EditingFinds; scores: ChapterScores } {
	const body = readable(text, tree);
	const known = new Set<string>();
	for (const name of names) for (const m of name.matchAll(WORD)) known.add(stem(m[0]));
	const finds: EditingFinds = { homophones: [], repeats: [], doubled: [], fillers: [], filters: [], adverbs: [], openings: [], wordy: [], cliches: [], long: [] };

	const lastUse = new Map<string, { index: number; find: EditingFind; listed: boolean }>();
	let previous: { word: string; from: number; to: number } | null = null;
	let index = 0;
	for (const m of body.matchAll(WORD)) {
		const from = m.index;
		const to = from + m[0].length;
		const word = fold(m[0]);
		const find: EditingFind = { from, to };
		if (previous && previous.word === word && ONLY_SPACE.test(body.slice(previous.to, from))) finds.doubled.push({ from: previous.from, to, note: `Twice in a row. Perhaps: ${m[0]}` });
		if (FILLERS.has(word) && !(word === "rather" && /^\s+than\b/i.test(body.slice(to, to + 8)))) finds.fillers.push(find);
		if (FILTERS.has(word)) finds.filters.push(find);
		const base = stem(m[0]);
		const meaning = homophoneNote(m[0]);
		if (meaning && !(known.has(base) && /^\p{Lu}/u.test(m[0]))) finds.homophones.push({ from, to, note: meaning });
		if (!known.has(base)) {
			// A capital in the middle of a sentence is a name (Emily, Sicily), whether or not the Codex has it.
			const name = /^\p{Lu}/u.test(m[0]) && !SENTENCE_START.test(body.slice(Math.max(0, from - 12), from));
			if (word.length > 4 && word.endsWith("ly") && !NOT_ADVERBS.has(word) && !name) finds.adverbs.push(find);
			if (base.length > 3 && !COMMON.has(word) && /\p{L}/u.test(base)) {
				const last = lastUse.get(base);
				const near = !!last && index - last.index <= REPEAT_WINDOW;
				if (near && !last.listed) finds.repeats.push(last.find);
				if (near) finds.repeats.push(find);
				lastUse.set(base, { index, find, listed: near });
			}
		}
		previous = { word, from, to };
		index++;
	}
	for (const m of body.matchAll(FILLER_PHRASES)) finds.fillers.push({ from: m.index, to: m.index + m[0].length });
	for (const m of body.matchAll(FILTER_PHRASES)) finds.filters.push({ from: m.index, to: m.index + m[0].length });

	for (const m of body.matchAll(WORDY_PHRASES)) finds.wordy.push({ from: m.index, to: m.index + m[0].length, note: shorterFor(m[0]) });
	for (const m of body.matchAll(CLICHE_PHRASES)) finds.cliches.push({ from: m.index, to: m.index + m[0].length });

	const { sentences, paragraphs } = divide(body);
	const speech = speechRanges(text);
	finds.long = sentences.filter((s) => s.words >= LONG_SENTENCE).map(({ from, to, words }) => ({ from, to, words }));
	finds.openings = repeatedOpenings(body, sentences, speech);
	for (const id of ["repeats", "fillers", "filters"] as const) finds[id].sort((a, b) => a.from - b.from);
	return { finds, scores: { ease: readingEase(body.match(WORD) ?? [], sentences.length), sentences, paragraphs } };
}

/** Emphasised text of this many words or more is taken for a thought, which may be in any tense. */
const THOUGHT = 3;
const thoughts = (text: string, tree: Tree): Span[] => {
	const out: Span[] = [];
	tree.iterate({
		enter(node) {
			if (node.name !== "Emphasis") return undefined;
			if (countWordsInLine(text.slice(node.from, node.to)) >= THOUGHT) out.push([node.from, node.to]);
			return false;
		},
	});
	return out;
};

/** Grammar's list: the helper's finds and the doubled words, in the order of the text. Where both found the same words, the helper's stands. */
export function withDoubled(grammar: readonly EditingFind[], doubled: readonly EditingFind[]): EditingFind[] {
	return [...grammar, ...doubled.filter((d) => !grammar.some((g) => g.from < d.to && d.from < g.to))].sort((a, b) => a.from - b.from);
}

const correction = (find: HelperFind): string => {
	const words = find.suggestions.filter((s) => s.trim() !== "");
	if (words.length > 0) return `Perhaps: ${words.join(", ")}`;
	return find.suggestions.length > 0 ? "Perhaps leave it out" : find.message;
};

/** What the helper's report comes to for this text. `tense` is the one the story is told in, or null to go by most of the chapter's own verbs. */
export function helperFinds(text: string, report: CheckReport, tense: NarrationTense | null, names: Iterable<string> = [], tree: Tree = markdownParser.parse(text)): { finds: HelperFinds; tense: NarrationTense | null } {
	const skip = passedOver(text, tree);
	const kept = <T extends { from: number; to: number }>(finds: readonly T[]): T[] => finds.filter((f) => !touches(skip, f.from, f.to));
	const known = new Set<string>();
	for (const name of names) for (const m of name.matchAll(WORD)) known.add(stem(m[0]));
	// "Will", "Rose" and "Mark" can be people.
	const verbs = kept(report.verbs).filter((v) => !(/^\p{Lu}/u.test(text.slice(v.from, v.to)) && known.has(stem(text.slice(v.from, v.to)))));
	const slips = tenseSlips(verbs, [speechRanges(text), thoughts(text, tree)], tense);
	const noted = (finds: readonly HelperFind[]): EditingFind[] => kept(finds).map((f) => ({ from: f.from, to: f.to, note: correction(f) }));
	return { tense: slips.tense, finds: { spelling: noted(report.spelling), grammar: noted(report.grammar), tenses: slips.finds, passives: kept(report.passives).map(({ from, to }) => ({ from, to })) } };
}

/** Depth Check's look at a chapter (docs/depth-check.md), made only when the author asks. `people` are the characters' names. */
export function examineDepth(text: string, people: Iterable<string> = [], tree: Tree = markdownParser.parse(text)): DepthReport {
	const body = readable(text, tree);
	const breaks: number[] = [];
	tree.iterate({ enter: (node) => void (node.name === "HorizontalRule" && breaks.push(node.from)) });
	return depthCheck({ body, sentences: divide(body).sentences, speech: speechRanges(text), breaks, people });
}
