/**
 * The Flesch Reading Ease of a text: from its words in a sentence and its syllables in a word, a score from 0 to 100 where higher is easier. The
 * syllables are counted by rule, so a word may be one out; over a chapter that hardly moves the score. Pure.
 */
export interface ReadingEase {
	score: number;
	/** The score in words. */
	label: string;
	/** The rough reading age, for a reader in Britain. */
	age: string;
}

const BANDS: readonly (readonly [number, string, string])[] = [
	[90, "very easy", "10 to 11"],
	[80, "easy", "11 to 12"],
	[70, "fairly easy", "12 to 13"],
	[60, "plain English", "13 to 15"],
	[50, "fairly hard", "15 to 18"],
	[30, "hard", "university"],
	[0, "very hard", "graduate"],
];
/** Fewer words than this say too little for a score. */
export const EASE_WORDS = 100;

const VOWELS = /[aeiouy]+/g;
/** The syllables of one written word; one joined by hyphens is the sum of its parts. */
export function syllables(word: string): number {
	const parts = word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/æ|œ/g, "e").replace(/['’]/g, "").split(/[^a-z]+/).filter(Boolean);
	return Math.max(1, parts.reduce((n, p) => n + inPart(p), 0));
}
function inPart(part: string): number {
	const word = part.replace(/^some(?=.)/, "som").replace(/^(ever|ev)y(?=.)/, "evry"); // something, everything
	let n = word.match(VOWELS)?.length ?? 0;
	// Letters written and not said: made, whole, walked, makes, safely.
	if (/[^aeiouyl]e$|[aeiouy]le$|[aeiouy][^aeiouy]*[^aeiouytd]ed$|[aeiouy][^aeiouy]*(?:[^aeiouyscgzxh]|[^csaeiouy]h)es$|[aeiouy][^aeiouy]+e(?:ly|ment|ness|(?:ful|less)(?:ly|ness)?)$/.test(word)) n--;
	// Vowels side by side that are said apart: lion, serious, idea, ruin, poem, being, quiet, science.
	n += word.match(/(?<![tcsgx])i(?:a|o|u)|^reg(?=ion)|[aeiouy].*ea$|uin|oe[mt]|(?:[aeou]|[^aeiou]y)ing|[^aeiou]iet|quiet|scien|[^tcs]ien[ct]|[^aeiouy]ism$|cre[ao]/g)?.length ?? 0;
	return Math.max(1, n);
}

/** The score of a text already divided: its words, and how many sentences they make. Null when there is too little to go by. */
export function readingEase(words: readonly string[], sentences: number): ReadingEase | null {
	if (words.length < EASE_WORDS || sentences === 0) return null;
	const raw = 206.835 - 1.015 * (words.length / sentences) - 84.6 * (words.reduce((n, w) => n + syllables(w), 0) / words.length);
	const score = Math.round(Math.min(100, Math.max(0, raw)));
	const [, label, age] = BANDS.find(([from]) => score >= from)!;
	return { score, label, age };
}
