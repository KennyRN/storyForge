/**
 * The type styles (Brief 18, decision 123): every piece of text in the app is drawn by one named style, and the author can change a style's
 * font, weight and size on the Fonts page (Settings ▸ Fonts). The base fonts are what the styles follow unless one names its own: Interface and Writing, and Sidebar for everything in the storytelling side's left panel.
 * Pure data and small functions; the drawing is `ui/appearance.ts`, the sizes' ranges are docs/type-styles.md §4.
 */
import { FAMILY_INFO, isFontFamily, nearestWeight, type FontFamily } from "./fontFamilies";

export type BaseFont = "interface" | "sidebar" | "writing";
export const BASE_FONTS: readonly BaseFont[] = ["interface", "sidebar", "writing"];
/** The value a style's font holds when it follows its base font. */
export const FOLLOW = "base";
export type StyleFont = FontFamily | typeof FOLLOW;

export interface TypeStyle {
	id: string;
	name: string;
	/** Which base font it follows until it names its own. */
	base: "interface" | "writing";
	weight: number;
	/** Pixels. */
	size: number;
	/** The author can change the size and weight (the bar name is fixed: the font only). */
	fixed?: boolean;
	range: readonly [number, number];
	/** Where it is used, for the Settings sample. */
	sample: string;
}

/** The Interface styles, then the Writing styles. The Navigator's four parts (`APPEARANCE_PARTS`) are styles too, with their own stored keys and ranges (decisions 79 to 84). */
export const TYPE_STYLES = [
	{ id: "display", name: "display", base: "interface", weight: 600, size: 28, range: [20, 40], sample: "Welcome to Story Studio" },
	{ id: "title", name: "title", base: "interface", weight: 600, size: 20, range: [16, 28], sample: "The Lantern Cycle" },
	{ id: "smallHeading", name: "small heading", base: "interface", weight: 600, size: 12, range: [11, 18], sample: "Placed" },
	{ id: "body", name: "body", base: "interface", weight: 400, size: 13, range: [11, 16], sample: "Chapter 1: The Storm" },
	{ id: "libraryHeader", name: "library header", base: "interface", weight: 600, size: 12, range: [11, 18], sample: "Placed Chapters" },
	{ id: "placed", name: "placed", base: "interface", weight: 400, size: 13, range: [11, 18], sample: "Chapter 1: The Storm" },
	{ id: "unplaced", name: "unplaced", base: "interface", weight: 400, size: 13, range: [11, 18], sample: "Chapter 9: The Return" },
	{ id: "dataLabel", name: "data label", base: "interface", weight: 400, size: 13, range: [11, 18], sample: "Default PoV:" },
	{ id: "data", name: "data", base: "interface", weight: 400, size: 13, range: [11, 18], sample: "Jane Harbour" },
	{ id: "bodyBold", name: "body bold", base: "interface", weight: 600, size: 13, range: [11, 16], sample: "Book 1: The Harbour Wakes" },
	{ id: "hint", name: "hint", base: "interface", weight: 400, size: 12, range: [11, 14], sample: "Nothing here yet" },
	{ id: "barName", name: "data bar", base: "interface", weight: 700, size: 14, fixed: true, range: [14, 14], sample: "The Storm" },
	{ id: "prose", name: "chapter", base: "writing", weight: 400, size: 20, range: [14, 32], sample: "The harbour woke slowly." },
	{ id: "reading", name: "read-only context fields", base: "writing", weight: 400, size: 15, range: [12, 22], sample: "The harbour woke slowly." },
	{ id: "fields", name: "context and library fields", base: "writing", weight: 400, size: 14, range: [11, 20], sample: "A plot note, a synopsis, a description." },
] as const satisfies readonly TypeStyle[];
export type TypeStyleId = (typeof TYPE_STYLES)[number]["id"];
export const INTERFACE_STYLES = TYPE_STYLES.filter((s) => s.base === "interface");
export const WRITING_STYLES = TYPE_STYLES.filter((s) => s.base === "writing");

/**
 * The base fonts' defaults: SN Pro, except in the storytelling side's left sidebar, which is Sofia Sans throughout (Kenny, 1 January 2027; its Codex list names
 * Sofia Sans Semi Condensed for itself, `APPEARANCE_DEFAULTS`). A stored value that no longer exists draws the default.
 */
export const BASE_DEFAULTS: Record<BaseFont, FontFamily> = { interface: "SN Pro", sidebar: "Sofia Sans", writing: "SN Pro" };

export const styleOf = (id: string): TypeStyle => TYPE_STYLES.find((s) => s.id === id) as TypeStyle;
export const isStyleFont = (v: unknown): v is StyleFont => v === FOLLOW || isFontFamily(v);
export const isStyleSize = (id: TypeStyleId, v: unknown): boolean => {
	const [lo, hi] = styleOf(id).range;
	return typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
};

/** The family a style draws: its own, else its base font's. */
export function resolvedFont(own: StyleFont, base: FontFamily): FontFamily {
	return own === FOLLOW ? base : own;
}
/** The weight the resolved family really has, nearest the chosen one. */
export const styleWeight = (family: FontFamily, weight: number): number => nearestWeight(family, weight);
export const familyCss = (family: FontFamily): string => FAMILY_INFO[family].css;
