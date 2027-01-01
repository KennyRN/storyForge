import { DEPTH_LISTS, formsOf, parseDepthLists, type DepthKind, type DepthLists, type Hint } from "./depthLists";
import { touches, type Span } from "./report";

/**
 * Depth Check (docs/depth-check.md): four linked looks at a finished chapter. Which senses appear and where; whether their weight sits at the opening
 * with a low hum after; whether the details carry the character's opinion; and which plain nouns arrive bare. It points at words and says nothing of
 * their worth: no score, no target, no wording. Pure, and read only when asked.
 *
 * It works from word lists and the words either side, with no grammar behind it. Whether a sentence is woven or static is its weakest judgement, good
 * enough to shade a map and not to be shown as a verdict on one sentence.
 */
export const DEPTH = {
	/** The opening's length, and the longest stretch of the tail that may pass with no sense touched. */
	openingWords: 500,
	/** The map's rolling window, and its step. */
	windowWords: 120,
	windowStep: 40,
	/** This many static sense sentences in a row, in the tail, are a late jump. */
	staticRun: 3,
} as const;

export interface DepthText {
	/** The chapter, with everything that isn't prose blanked out, character for character. */
	body: string;
	sentences: readonly { from: number; to: number }[];
	speech: readonly Span[];
	/** Where a scene break stands; the words after one are a new opening. */
	breaks: readonly number[];
	/** The characters' names, whole. */
	people: Iterable<string>;
}

export interface DepthHit {
	from: number;
	to: number;
	/** The sense, and the kind within it. */
	sense: string;
	kind: string;
	term: string;
	opening: boolean;
	/** An opinion marker stands in the same sentence. */
	opinion: boolean;
}
/** A plain noun's first mention in an opening: 1, it arrives bare; 2, it has an image; 3, the image carries an opinion. */
export interface DepthNoun {
	from: number;
	to: number;
	rung: 1 | 2 | 3;
}
export interface DepthFlag {
	kind: "jump" | "silence";
	from: number;
	to: number;
	/** How far through the chapter it starts, 0 to 1. */
	at: number;
	/** A jump's: description with no one doing anything, rather than a stretch fuller than the opening. */
	static?: boolean;
	/** A jump's senses and words that the opening doesn't have. */
	fresh?: string[];
}
export interface DepthWindow {
	from: number;
	to: number;
	/** Sense words in every 100. */
	density: number;
	/** The share of its sense sentences that are static, 0 to 1. */
	still: number;
	opening: boolean;
}
export interface DepthReport {
	words: number;
	hits: DepthHit[];
	/** Filter words, in the whole chapter; `opening` is whether each is in an opening. */
	filters: { from: number; to: number; opening: boolean }[];
	nouns: DepthNoun[];
	windows: DepthWindow[];
	flags: DepthFlag[];
	/** Where each scene break falls, 0 to 1. */
	breaks: number[];
	/** How much of the chapter the first opening is, 0 to 1. */
	openingShare: number;
	/** Every sense in the lists, in order, with the openings' counts. */
	opening: { sense: string; present: number; opinion: number }[];
}

const words = (text: string): Set<string> => new Set(text.trim().split(/\s+/));
const DETERMINERS = words("a an the this that these those his her its their my your our no some any every each another one's");
/** Words that can stand before or after a noun and say nothing of what it is like. */
const FUNCTION = words(`a an the this that these those his her its their my your our no some any every each another and or but nor so yet if as than then of in on at by to from for with
	without into onto over under up down off out through across along around past near behind before after above below beneath between among against towards toward until till while when where
	who whom whose which what how why is are was were be been being am has have had do does did will would can could shall should may might must not never i he she it we they you him them me us
	there here all both either neither just only even still also again back away once`);
/** Words before a noun that are no image of it: which one, or how many. */
const COUNTING = words("other same next last first second third only own whole very one two three four five six seven eight nine ten few several many more most such nearest main");
const SUBJECTS = words("i he she we they you who");
/** What may stand between a subject and its verb. */
const BETWEEN = words("had have has would could should will can may might must did do does not never just then also still always often soon suddenly finally only even almost nearly already both all i'd");
const BE = words("am is are was were be been being");
/** Before these, a base form is a verb. */
const BEFORE_VERB = words("i you we they to not didn't don't doesn't never would could can must might will should did do and wouldn't couldn't can't won't");
/** Forms of the past that end a noun phrase as plainly as "was" does. */
const PAST = words("fell came went shone grew spread caught hung lay stood ran rose sank cut died left broke began swept struck threw made took held crept stole slid got burnt shook");
const DESCRIBES = words("of with that whose where which");

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;

interface Token {
	from: number;
	to: number;
	word: string;
	capital: boolean;
	/** Only spaces stand between it and the word before. */
	joined: boolean;
	sentence: number;
}
type ListId = keyof DepthLists;
interface Entry {
	parts: string[];
	hint?: Hint;
	form: "base" | "s" | "other";
	id: ListId;
	list: DepthKind;
	term: string;
}

/** Every form of every entry, by its first word, the longest phrases first. */
function index(lists: DepthLists): Map<string, Entry[]> {
	const out = new Map<string, Entry[]>();
	for (const id of ["filters", "senses", "opinion", "nouns"] as const)
		for (const list of lists[id])
			for (const { term, hint } of list.entries) {
				const phrase = /[\s…]/.test(term);
				const forms = phrase ? [{ form: term, kind: "other" as const }] : formsOf(term, hint === "noun" || id === "nouns");
				for (const { form, kind } of forms) {
					const parts = form.replace(/…/g, " … ").split(/\s+/).filter(Boolean);
					const at = out.get(parts[0]) ?? [];
					at.push({ parts, ...(hint ? { hint } : {}), form: kind, id, list, term });
					out.set(parts[0], at);
				}
			}
	for (const all of out.values()) all.sort((a, b) => b.parts.length - a.parts.length);
	return out;
}
const DEFAULT = parseDepthLists(DEPTH_LISTS);
const DEFAULT_INDEX = index(DEFAULT);

/** The index of the token after the phrase, or -1. `…` stands for up to three words; a phrase doesn't cross punctuation. */
function phraseEnd(tokens: readonly Token[], start: number, parts: readonly string[]): number {
	let at = start + 1;
	for (let p = 1; p < parts.length; p++) {
		const gap = parts[p] === "…" ? (p++, 3) : 0;
		let k = at;
		while (k <= at + gap && tokens[k]?.joined && tokens[k].word !== parts[p]) k++;
		if (k > at + gap || !tokens[k]?.joined) return -1;
		at = k + 1;
	}
	return at;
}

export function depthCheck(text: DepthText, lists: DepthLists = DEFAULT): DepthReport {
	const { body, sentences, speech } = text;
	const entries = lists === DEFAULT ? DEFAULT_INDEX : index(lists);
	const still = new Set(lists.still.flatMap((k) => k.entries).flatMap((e) => formsOf(e.term).map((f) => f.form)));
	const people = new Set<string>();
	for (const name of text.people) for (const m of name.matchAll(WORD)) if (/^\p{Lu}/u.test(m[0])) people.add(m[0].toLowerCase().replace(/’/g, "'"));

	const tokens: Token[] = [];
	let sentence = 0;
	for (const m of body.matchAll(WORD)) {
		while (sentence < sentences.length - 1 && m.index >= sentences[sentence].to) sentence++;
		const last = tokens[tokens.length - 1];
		tokens.push({ from: m.index, to: m.index + m[0].length, word: m[0].toLowerCase().replace(/’/g, "'"), capital: /^\p{Lu}/u.test(m[0]), joined: !!last && /^[ \t*_]+$/.test(body.slice(last.to, m.index)), sentence });
	}
	const total = tokens.length;
	const share = (token: number): number => (total === 0 ? 0 : token / total);

	// The zones: an opening at the start and after every scene break, and the tail between them.
	const starts = [0, ...text.breaks.map((b) => tokens.findIndex((t) => t.from >= b)).filter((i) => i > 0)];
	/** The opening a word belongs to, or the last one before it. */
	const zoneOf = (token: number): number => starts.filter((s) => s <= token).length - 1;
	const inOpening = (token: number): boolean => token - starts[zoneOf(token)] < DEPTH.openingWords;

	const isSpeech = (t: Token): boolean => touches(speech, t.from, t.to);
	/** Whether the word is used as its hint asks, by the words either side. */
	const used = (e: Entry, i: number): boolean => {
		const before = tokens[i].joined ? tokens[i - 1].word : "";
		const after = tokens[i + 1]?.joined ? tokens[i + 1].word : "";
		if (e.hint === "verb") return e.form === "other" || (e.form === "base" ? BEFORE_VERB.has(before) : !DETERMINERS.has(before) && before !== "of");
		if (e.hint === "noun") return e.form === "s" ? !SUBJECTS.has(before) && before !== "it" : !BEFORE_VERB.has(before) && (after === "" || FUNCTION.has(after) || PAST.has(after) || after.endsWith("ed"));
		return true;
	};

	const hits: (DepthHit & { token: number; sentence: number })[] = [];
	const filters: DepthReport["filters"] = [];
	const nounsAt: { token: number; term: string }[] = [];
	const opinionIn = new Set<number>();
	const sensedIn = new Set<number>();
	for (let i = 0; i < total; i++) {
		const t = tokens[i];
		// "She smelled the tar" puts her between the reader and the tar, where "the smell of tar" does not.
		const through = /^(?:smell|tast)(?:s|es|ed|t|e|ing)?$/.test(t.word) && t.joined && (SUBJECTS.has(tokens[i - 1].word) || people.has(tokens[i - 1].word) || /^(?:could|can)$/.test(tokens[i - 1].word));
		if (through) {
			filters.push({ from: t.from, to: t.to, opening: inOpening(i) });
			continue;
		}
		let end = -1;
		const entry = entries.get(t.word)?.find((e) => (e.parts.length > 1 ? (end = phraseEnd(tokens, i, e.parts)) !== -1 : used(e, i) && !(e.term === "too" && !tokens[i + 1]?.joined)));
		if (!entry || (t.capital && i > 0 && tokens[i - 1].sentence === t.sentence && t.joined)) continue; // a capital in mid-sentence is a name
		const last = entry.parts.length > 1 ? tokens[end - 1] : t;
		if (entry.id === "filters") filters.push({ from: t.from, to: last.to, opening: inOpening(i) });
		else if (entry.id === "opinion") opinionIn.add(t.sentence);
		else if (entry.id === "nouns") nounsAt.push({ token: i, term: entry.term });
		else {
			hits.push({ from: t.from, to: last.to, sense: entry.list.list, kind: entry.list.kind, term: entry.term, opening: inOpening(i), opinion: false, token: i, sentence: t.sentence });
			sensedIn.add(t.sentence);
		}
		if (entry.parts.length > 1) i = end - 1;
	}
	// A question in the narration is the character wondering.
	sentences.forEach((s, i) => {
		if (/\?["'”’)*_]*$/.test(body.slice(s.from, s.to).trimEnd()) && !touches(speech, s.from, s.to)) opinionIn.add(i);
	});
	for (const h of hits) h.opinion = opinionIn.has(h.sentence);

	// Static: a sentence of description in which no character does anything.
	const first = new Map<number, number>();
	tokens.forEach((t, i) => first.has(t.sentence) || first.set(t.sentence, i));
	const isStatic = (s: number): boolean => {
		let spoken = true;
		for (let i = first.get(s) ?? total; i < total && tokens[i].sentence === s; i++) {
			if (isSpeech(tokens[i])) continue;
			spoken = false;
			if (!SUBJECTS.has(tokens[i].word) && !(tokens[i].capital && people.has(tokens[i].word))) continue;
			let v = i + 1;
			while (tokens[v]?.joined && (BETWEEN.has(tokens[v].word) || (tokens[v].word.endsWith("ly") && tokens[v].word.length > 4) || people.has(tokens[v].word))) v++;
			if (!tokens[v]?.joined) continue;
			if (BE.has(tokens[v].word)) {
				const doing = tokens[v + 1];
				if (doing?.joined && doing.word.endsWith("ing") && !still.has(doing.word)) return false;
			} else if (!still.has(tokens[v].word) && !FUNCTION.has(tokens[v].word)) return false;
		}
		return !spoken; // all speech: neither
	};
	const staticIn = new Set([...sensedIn].filter(isStatic));

	// The plain nouns' first mentions, in the openings.
	const nouns: DepthNoun[] = [];
	const met = new Set<string>();
	for (const { token: i, term } of nounsAt) {
		const t = tokens[i];
		if (isSpeech(t) || met.has(term)) continue;
		met.add(term);
		if (!inOpening(i)) continue;
		let b = i;
		while (tokens[b].joined && COUNTING.has(tokens[b - 1].word)) b--;
		const before = tokens[b].joined ? tokens[b - 1].word : "";
		const described = (before !== "" && !FUNCTION.has(before) && !DETERMINERS.has(before) && !before.endsWith("'s") && !before.endsWith("s'")) || (!!tokens[i + 1]?.joined && DESCRIBES.has(tokens[i + 1].word));
		const near = (set: ReadonlySet<number>): boolean => set.has(t.sentence) || set.has(t.sentence + 1);
		const [sensed, judged] = [near(sensedIn), near(opinionIn)];
		nouns.push({ from: t.from, to: t.to, rung: sensed && judged ? 3 : sensed || judged || described ? 2 : 1 });
	}

	// The map. Counts up to each word make a window's sum a subtraction.
	const upTo = new Uint32Array(total + 1);
	for (const h of hits) upTo[h.token + 1]++;
	for (let i = 0; i < total; i++) upTo[i + 1] += upTo[i];
	const windows: (DepthWindow & { a: number; b: number })[] = [];
	for (let a = 0; a < total; a += DEPTH.windowStep) {
		const b = Math.min(total, a + DEPTH.windowWords);
		const inside = new Set<number>();
		for (let i = a; i < b; i++) if (sensedIn.has(tokens[i].sentence)) inside.add(tokens[i].sentence);
		windows.push({ a, b, from: tokens[a].from, to: tokens[b - 1].to, density: ((upTo[b] - upTo[a]) / (b - a)) * 100, still: inside.size === 0 ? 0 : [...inside].filter((s) => staticIn.has(s)).length / inside.size, opening: inOpening(a) });
		if (b === total) break;
	}

	// Late jumps: a run of static sense sentences, or a stretch fuller than any part of its own opening. (The design had the
	// opening's middle value, which a lightly sensory opening makes so low that it flagged half of each published chapter it was tried on.)
	const jumps: { a: number; b: number; static: boolean }[] = [];
	let run: number[] = [];
	const closeRun = (): void => {
		if (run.length >= DEPTH.staticRun) jumps.push({ a: first.get(run[0])!, b: (first.get(run[run.length - 1] + 1) ?? total) - 1, static: true });
		run = [];
	};
	for (let s = 0; s < sentences.length; s++) {
		const start = first.get(s);
		if (start === undefined) continue;
		if (staticIn.has(s) && !inOpening(start) && (run.length === 0 || zoneOf(first.get(run[0])!) === zoneOf(start))) run.push(s);
		else closeRun();
	}
	closeRun();
	starts.forEach((start, z) => {
		const end = starts[z + 1] ?? total;
		const level = Math.max(0, ...windows.filter((w) => w.a >= start && w.b <= Math.min(end, start + DEPTH.openingWords)).map((w) => w.density));
		if (level === 0) return; // an opening with nothing in it is no measure
		for (const w of windows) if (w.a >= start + DEPTH.openingWords && w.b <= end && w.b - w.a === DEPTH.windowWords && w.density > level) jumps.push({ a: w.a, b: w.b - 1, static: false });
	});
	jumps.sort((x, y) => Number(x.static) - Number(y.static) || x.a - y.a);
	const merged: typeof jumps = [];
	for (const j of jumps) {
		const last = merged[merged.length - 1];
		if (last && !last.static && !j.static && j.a <= last.b + 1 && zoneOf(last.a) === zoneOf(j.a)) last.b = Math.max(last.b, j.b);
		else merged.push({ ...j });
	}
	// Where a full stretch has a static run in it, the run is the thing to go to.
	const kept = merged.filter((j) => j.static || !merged.some((run) => run.static && run.a <= j.b && j.a <= run.b));
	const flags: DepthFlag[] = kept.map(({ a, b, static: isStaticRun }) => {
		const start = starts[zoneOf(a)];
		const open = hits.filter((h) => h.token >= start && h.token < start + DEPTH.openingWords);
		const [senses, terms] = [new Set(open.map((h) => h.sense)), new Set(open.map((h) => h.term))];
		const here = hits.filter((h) => h.token >= a && h.token <= b);
		const fresh = [...new Set([...here.filter((h) => !senses.has(h.sense)).map((h) => h.sense.toLowerCase()), ...here.filter((h) => !terms.has(h.term)).map((h) => `“${body.slice(h.from, h.to).toLowerCase()}”`)])];
		return { kind: "jump", from: tokens[a].from, to: tokens[b].to, at: share(a), static: isStaticRun, fresh };
	});

	// Silences: the tail between one sense word and the next.
	starts.forEach((start, z) => {
		const end = starts[z + 1] ?? total;
		let from = start + DEPTH.openingWords;
		for (const at of [...hits.filter((h) => h.token >= from && h.token < end).map((h) => h.token), end]) {
			if (at - from >= DEPTH.openingWords) flags.push({ kind: "silence", from: tokens[from].from, to: tokens[at - 1].to, at: share(from) });
			from = at + 1;
		}
	});
	flags.sort((x, y) => x.from - y.from);

	const opening = [...new Set(lists.senses.map((k) => k.list))].map((sense) => {
		const open = hits.filter((h) => h.opening && h.sense === sense);
		return { sense, present: open.length, opinion: open.filter((h) => h.opinion).length };
	});
	return {
		words: total,
		hits: hits.map(({ token: _t, sentence: _s, ...h }) => h),
		filters,
		nouns,
		windows: windows.map(({ a: _a, b: _b, ...w }) => w),
		flags,
		breaks: starts.slice(1).map(share),
		openingShare: total === 0 ? 0 : Math.min(1, DEPTH.openingWords / total, (starts[1] ?? total) / total),
		opening,
	};
}
