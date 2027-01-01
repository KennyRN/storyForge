/**
 * What the checking helper answers about a text (`src-tauri/checker`, docs/checker.md). Places are `[from, to)` in the text, as JavaScript counts.
 * The helper reports what it sees; what to make of it is decided here, in `tenses.ts`, and in the app's own tools.
 */
export interface HelperFind {
	from: number;
	to: number;
	message: string;
	/** The likeliest corrections, the best first; an empty one means the words can go. */
	suggestions: string[];
}
export interface HelperVerb {
	from: number;
	to: number;
	form: "past" | "present" | "future";
}
export interface CheckReport {
	spelling: HelperFind[];
	grammar: HelperFind[];
	/** The verbs that plainly show a tense. */
	verbs: HelperVerb[];
	passives: { from: number; to: number }[];
}

export type Span = readonly [from: number, to: number];

/** Whether `[from, to)` touches any of `spans` (in order, not overlapping). */
export function touches(spans: readonly Span[], from: number, to: number): boolean {
	let low = 0;
	let high = spans.length;
	while (low < high) {
		const mid = (low + high) >> 1;
		if (spans[mid][1] <= from) low = mid + 1;
		else high = mid;
	}
	return low < spans.length && spans[low][0] < to;
}
