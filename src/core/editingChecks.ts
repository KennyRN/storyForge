import type { Tree } from "@lezer/common";
import { markdownParser } from "../../shared/editor/markdownTree";
import { protectedRangesFromTree } from "../../shared/editor/typing/protectedText";
import { countWordsInLine } from "./wordCount";

/**
 * The editing side's light-touch checks: pure functions over a chapter's text that say where to look, and nothing more. They change nothing and
 * judge nothing; each find is a place in the text. Headings, code, comments, link targets and the rest of the text the typing aids leave alone are
 * passed over. The word lists are English with British spellings first.
 */
export type EditingCheckId = "repeats" | "doubled" | "fillers" | "filters" | "adverbs" | "long";

export interface EditingCheck {
	id: EditingCheckId;
	label: string;
	hint: string;
}

/** Another use of a word within this many words is a repeat. */
export const REPEAT_WINDOW = 40;
/** A sentence of this many words or more is a long one. */
export const LONG_SENTENCE = 40;

export const EDITING_CHECKS: readonly EditingCheck[] = [
	{ id: "repeats", label: "Repeated words", hint: `The same word again within ${REPEAT_WINDOW} words. Common words and Codex names are left out.` },
	{ id: "doubled", label: "Doubled words", hint: "The same word twice in a row." },
	{ id: "fillers", label: "Filler words", hint: "Words a sentence can often do without." },
	{ id: "filters", label: "Filter words", hint: "Words that put a character between the reader and what happens." },
	{ id: "adverbs", label: "Adverbs", hint: "Words ending in -ly. A stronger verb may do." },
	{ id: "long", label: "Long sentences", hint: `Sentences of ${LONG_SENTENCE} words or more.` },
];

/** A place in the text, `[from, to)`; `words` is a long sentence's length. */
export interface EditingFind {
	from: number;
	to: number;
	words?: number;
}
export type EditingFinds = Record<EditingCheckId, EditingFind[]>;

const list = (words: string): ReadonlySet<string> => new Set(words.trim().split(/\s+/));

const FILLERS = list("just really very quite rather somewhat actually basically literally simply totally completely absolutely definitely certainly suddenly slightly almost");
const FILLER_PHRASES = /(?<![\p{L}\p{N}])(?:sort of|kind of|a bit|in order to|(?:began|begun|started) to)(?![\p{L}\p{N}])/giu;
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

/** The text with everything the checks pass over blanked out, character for character, so places in it are places in the text. */
function readable(text: string, tree: Tree): string {
	const skip: [number, number][] = protectedRangesFromTree(tree, (a, b) => text.slice(a, b)).map(([a, b]) => [a, b]);
	tree.iterate({
		enter(node) {
			if (!/^(?:ATX|Setext)Heading\d$/.test(node.name)) return undefined;
			skip.push([node.from, node.to]);
			return false;
		},
	});
	skip.sort((a, b) => a[0] - b[0]);
	let out = "";
	let at = 0;
	for (const [from, to] of skip) {
		if (to <= at) continue;
		const start = Math.max(from, at);
		out += text.slice(at, start) + text.slice(start, to).replace(/[^\n]/g, "\0"); // not a space: words either side of it aren't neighbours
		at = to;
	}
	return out + text.slice(at);
}

/** Runs every check. `names` are the project's own names (Codex titles, aliases, the word list), whose words are never repeats or adverbs. */
export function runEditingChecks(text: string, names: Iterable<string> = [], tree: Tree = markdownParser.parse(text)): EditingFinds {
	const body = readable(text, tree);
	const known = new Set<string>();
	for (const name of names) for (const m of name.matchAll(WORD)) known.add(stem(m[0]));
	const finds: EditingFinds = { repeats: [], doubled: [], fillers: [], filters: [], adverbs: [], long: [] };

	const lastUse = new Map<string, { index: number; find: EditingFind; listed: boolean }>();
	let previous: { word: string; from: number; to: number } | null = null;
	let index = 0;
	for (const m of body.matchAll(WORD)) {
		const from = m.index;
		const to = from + m[0].length;
		const word = fold(m[0]);
		const find: EditingFind = { from, to };
		if (previous && previous.word === word && ONLY_SPACE.test(body.slice(previous.to, from))) finds.doubled.push({ from: previous.from, to });
		if (FILLERS.has(word) && !(word === "rather" && /^\s+than\b/i.test(body.slice(to, to + 8)))) finds.fillers.push(find);
		if (FILTERS.has(word)) finds.filters.push(find);
		const base = stem(m[0]);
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

	for (let lineFrom = 0; lineFrom <= body.length; ) {
		const end = body.indexOf("\n", lineFrom);
		const lineTo = end === -1 ? body.length : end;
		const line = body.slice(lineFrom, lineTo);
		const add = (a: number, b: number): void => {
			const words = countWordsInLine(line.slice(a, b));
			if (words < LONG_SENTENCE) return;
			const lead = /^\s*/.exec(line.slice(a, b))![0].length;
			finds.long.push({ from: lineFrom + a + lead, to: lineFrom + b, words });
		};
		let start = 0;
		for (const m of line.matchAll(SENTENCE_END)) {
			if (TITLES.test(line.slice(Math.max(0, m.index - 6), m.index + 1))) continue;
			add(start, m.index + m[0].length);
			start = m.index + m[0].length;
		}
		add(start, line.trimEnd().length);
		lineFrom = lineTo + 1;
	}
	for (const id of ["repeats", "fillers", "filters"] as const) finds[id].sort((a, b) => a.from - b.from);
	return finds;
}
