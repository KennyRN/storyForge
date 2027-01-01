import type { Span } from "./report";

/**
 * Where the characters are speaking: text in double or single quotation marks, curly or straight. Speech ends at its closing mark; a speech with
 * none runs to the paragraph's end, as it does when one speech covers several paragraphs. A single mark with no partner is an apostrophe ("’twas",
 * "‘twas"), so it opens nothing. Pure.
 */
export function speechRanges(text: string): Span[] {
	const out: Span[] = [];
	for (let start = 0; start <= text.length; ) {
		const newline = text.indexOf("\n", start);
		const end = newline === -1 ? text.length : newline;
		inParagraph(text, start, end, out);
		start = end + 1;
	}
	return out;
}

const LETTER = /[\p{L}\p{N}]/u;
/** A mark after these can open speech: a paragraph's start, a space, a dash, an opening bracket, emphasis, or another opening mark. */
const OPENS_AFTER = /[\s—–\-([*_“‘"']/;

/** Words that begin with an apostrophe, whichever way round it was typed. */
const ELISION = /^(?:twas|tis|twere|twill|twould|em|til|cause|bout|n)(?![\p{L}])/iu;

function inParagraph(text: string, start: number, end: number, out: Span[]): void {
	for (let i = start; i < end; i++) {
		const c = text[i];
		const opens = c === "“" || ((c === '"' || c === "‘" || c === "'") && (i === start || OPENS_AFTER.test(text[i - 1])) && i + 1 < end && !/\s/.test(text[i + 1]));
		if (!opens || (c !== "“" && c !== '"' && ELISION.test(text.slice(i + 1, i + 8)))) continue;
		const single = c === "‘" || c === "'";
		const close = single ? closingSingle(text, i + 1, end, c === "‘" ? "’" : "'") : text.slice(i + 1, end).search(c === "“" ? /”/ : /"/);
		if (close === -1 && single) continue;
		const to = close === -1 ? end : single ? close + 1 : i + 1 + close + 1;
		out.push([i, to]);
		i = to - 1;
	}
}

/** The mark that closes single quotes: one after punctuation if there is one, as speech ends in some; else the first that isn't inside a word. */
function closingSingle(text: string, from: number, end: number, mark: string): number {
	let first = -1;
	for (let i = from; i < end; i++) {
		if (text[i] !== mark || (i + 1 < end && LETTER.test(text[i + 1]))) continue;
		if (/[.,!?…—–*_”"]/.test(text[i - 1])) return i;
		if (first === -1) first = i;
	}
	return first;
}
