/**
 * The families the author can choose for the storytelling side's four parts (decision 79), with what each file really has
 * (docs/navigator.md §1, read from the files with fontTools). Pure data and two small functions.
 * Atkinson Hyperlegible Next still ships but is not here: it is the notifications' own face (Brief 31, theme/typeStyles.css) and can't be chosen. A stored one draws its place's default.
 */
export const FONT_FAMILIES = ["SN Pro", "Aleo", "Courier Prime", "Fraunces", "Sofia Sans", "Sofia Sans Semi Condensed", "Sofia Sans Condensed"] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export interface FamilyInfo {
	/** The weights the family can draw, in its own steps (a variable axis in hundreds, or the static files'). */
	weights: readonly number[];
	/** Fraunces only: the Softness (0–100) and Wonk (0–1) axes. */
	softWonk: boolean;
	/** The `font-family` value: the family, then Arial for the characters it lacks (decision 57), then the system sans-serif. */
	css: string;
}

const hundreds = (from: number, to: number): number[] => Array.from({ length: (to - from) / 100 + 1 }, (_, i) => from + i * 100);
const FALLBACK = 'Arial, -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';

export const FAMILY_INFO: Record<FontFamily, FamilyInfo> = {
	"SN Pro": { weights: hundreds(200, 900), softWonk: false, css: `"SN Pro", ${FALLBACK}` },
	Aleo: { weights: hundreds(100, 900), softWonk: false, css: `"Aleo", ${FALLBACK}` },
	"Courier Prime": { weights: [400, 700], softWonk: false, css: `"Courier Prime", ${FALLBACK}` },
	Fraunces: { weights: hundreds(100, 900), softWonk: true, css: `"Fraunces", ${FALLBACK}` },
	// Sofia Sans (1.10.0, in Inter's place): three widths, each its own family with a real italic; the variable axis runs 1 to 1000, offered in hundreds.
	"Sofia Sans": { weights: hundreds(100, 1000), softWonk: false, css: `"Sofia Sans", ${FALLBACK}` },
	"Sofia Sans Semi Condensed": { weights: hundreds(100, 1000), softWonk: false, css: `"Sofia Sans Semi Condensed", ${FALLBACK}` },
	"Sofia Sans Condensed": { weights: hundreds(100, 1000), softWonk: false, css: `"Sofia Sans Condensed", ${FALLBACK}` },
};

export function isFontFamily(v: unknown): v is FontFamily {
	return typeof v === "string" && (FONT_FAMILIES as readonly string[]).includes(v);
}

/** The weight the family has nearest to `weight` (the lighter on a tie): changing font keeps the weight where it can. */
export function nearestWeight(family: FontFamily, weight: number): number {
	let best = FAMILY_INFO[family].weights[0];
	for (const w of FAMILY_INFO[family].weights) if (Math.abs(w - weight) < Math.abs(best - weight)) best = w;
	return best;
}
