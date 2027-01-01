import { touches, type HelperVerb, type Span } from "./report";

/** The tense a story is told in. */
export type NarrationTense = "past" | "present";

export interface TenseFind {
	from: number;
	to: number;
	/** What to look at: "Present", or for "will" the word it may want to be. */
	note: string;
}

/**
 * The verbs that slip out of the story's tense. Speech is passed over (a character may speak in any tense) and so is whatever else the caller
 * puts in `quiet` (thoughts in italics, code, headings). With no tense chosen, it is the one most of the narration's verbs are in. Pure.
 */
export function tenseSlips(verbs: readonly HelperVerb[], quiet: readonly Span[][], chosen: NarrationTense | null): { tense: NarrationTense | null; finds: TenseFind[] } {
	const told = verbs.filter((v) => !quiet.some((spans) => touches(spans, v.from, v.to)));
	const past = told.filter((v) => v.form === "past").length;
	const present = told.filter((v) => v.form === "present").length;
	const tense = chosen ?? (past + present === 0 ? null : past >= present ? "past" : "present");
	const finds: TenseFind[] = [];
	for (const { from, to, form } of told) {
		// "Will" belongs in a story told in the present, as "would" does in one told in the past.
		if (tense === "past" && form === "present") finds.push({ from, to, note: "Present tense" });
		else if (tense === "past" && form === "future") finds.push({ from, to, note: "Future tense: perhaps “would”" });
		else if (tense === "present" && form === "past") finds.push({ from, to, note: "Past tense" });
	}
	return { tense, finds };
}
