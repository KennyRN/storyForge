/**
 * The colour regions of the theme mode (Brief 25, Appendix A, decisions 182 and 184): Kenny's own names, in his six sections and his order, each
 * setting one or several of today's purposes (`--purpose-<name>`). The scheme-only names (`sur-scrim`, `dec-shadow`, `dec-shadow-mdl`) have no
 * row and are never copied. A region the specimen can't show still has its row, marked "not shown here", and is still copied.
 */
export type RegionSection = "SURFACES" | "DECORATION" | "TEXT" | "ACCENT" | "NOTICES" | "EDITOR: SELECTION AND FIND" | "EDITOR DRESSING" | "BUTTONS" | "THE CODEX LIST";

export interface Region {
	/** Kenny's name, used as written (row label and Copy theme). */
	id: string;
	section: RegionSection;
	/** The purposes it sets, without the `--purpose-` prefix. */
	purposes: readonly string[];
	/** False: the specimen can't show it (the row says so). */
	shown: boolean;
	/** Where the starting value comes from instead of the purpose's own: another region's value (the block-quote fill starts at the editor's background). */
	startsAs?: string;
	/** The contrast to report: this text on that region's colour (or, for a fill, the body text on it). */
	contrast?: { text: string; on: string; large?: boolean };
}

const r = (id: string, section: RegionSection, purposes: string[], extra: Partial<Region> = {}): Region => ({ id, section, purposes, shown: true, ...extra });
const NOT = { shown: false } as const;

export const REGIONS: readonly Region[] = [
	r("sur-panel-bg", "SURFACES", ["panel-bg"]),
	r("sur-editor-bg", "SURFACES", ["editor-bg", "length-rail"]),
	r("sur-raised-bg", "SURFACES", ["raised-bg"], { contrast: { text: "txt-body", on: "sur-raised-bg" } }),
	r("sur-raised-hvr", "SURFACES", ["raised-hover"]),
	r("dec-border", "DECORATION", ["border"]),
	r("dec-drag", "DECORATION", ["decoration"]),
	r("dec-border-err", "DECORATION", ["trouble"]),
	r("txt-body", "TEXT", ["text"], { contrast: { text: "txt-body", on: "sur-editor-bg" } }),
	r("txt-muted", "TEXT", ["text-muted"], { contrast: { text: "txt-muted", on: "sur-editor-bg" } }),
	r("txt-stats", "TEXT", ["stats"], { contrast: { text: "txt-stats", on: "sur-panel-bg" } }),
	r("txt-heading-sml", "TEXT", ["small-heading"], { contrast: { text: "txt-heading-sml", on: "sur-panel-bg" } }),
	r("txt-heading-lib", "TEXT", ["library-header"], { ...NOT, contrast: { text: "txt-heading-lib", on: "sur-panel-bg" } }),
	r("txt-data-lbl", "TEXT", ["data-label"], { ...NOT, contrast: { text: "txt-data-lbl", on: "sur-panel-bg" } }),
	r("txt-data-val", "TEXT", ["data-value"], { ...NOT, contrast: { text: "txt-data-val", on: "sur-panel-bg" } }),
	r("acc-base", "ACCENT", ["accent"]),
	r("txt-accent", "ACCENT", ["text-on-accent"], { contrast: { text: "txt-accent", on: "acc-base" } }),
	r("txt-accent-sc", "ACCENT", ["text-on-accent-shortcode"], { contrast: { text: "txt-accent-sc", on: "acc-base" } }),
	r("txt-accent-hst", "ACCENT", ["text-on-accent-history"], { ...NOT, contrast: { text: "txt-accent-hst", on: "acc-base" } }),
	r("acc-ring-fcs", "ACCENT", ["focus-ring"]),
	r("acc-ring-heat", "ACCENT", ["heat-ring"], NOT),
	...(["error", "warning", "information", "success"] as const).flatMap((k) => [
		r(`ntc-${k}`, "NOTICES", [`notice-${k}-fill`], { contrast: { text: "txt-body", on: `ntc-${k}` } }),
		r(`ntc-${k}-edg`, "NOTICES", [`notice-${k}-edge`]),
	]),
	r("sur-editor-sel", "EDITOR: SELECTION AND FIND", ["selection"], { contrast: { text: "txt-body", on: "sur-editor-sel" } }),
	r("sur-editor-isl", "EDITOR: SELECTION AND FIND", ["selection-inactive"], { contrast: { text: "txt-body", on: "sur-editor-isl" } }),
	r("sur-editor-fmh", "EDITOR: SELECTION AND FIND", ["find-match"], { contrast: { text: "txt-body", on: "sur-editor-fmh" } }),
	r("sur-editor-fmh-edg", "EDITOR: SELECTION AND FIND", ["find-match-outline"]),
	r("sur-editor-cmh", "EDITOR: SELECTION AND FIND", ["find-current-fill"], { contrast: { text: "txt-body", on: "sur-editor-cmh" } }),
	r("sur-editor-cmh-edg", "EDITOR: SELECTION AND FIND", ["find-current"]),
	r("txt-body-emp-bld", "EDITOR DRESSING", ["emphasis-bold"], { contrast: { text: "txt-body-emp-bld", on: "sur-editor-bg" } }),
	r("txt-body-emp-itl", "EDITOR DRESSING", ["emphasis-italic"], { contrast: { text: "txt-body-emp-itl", on: "sur-editor-bg" } }),
	r("txt-body-emp-bit", "EDITOR DRESSING", ["emphasis-bold-italic"], { contrast: { text: "txt-body-emp-bit", on: "sur-editor-bg" } }),
	...(
		[
			["note", "note"],
			["tip", "tip"],
			["imp", "important"],
			["warn", "warning"],
			["cau", "caution"],
		] as const
	).flatMap(([short, long]) => [
		r(`sur-editor-${short}`, "EDITOR DRESSING", [`alert-${long}-fill`], { contrast: { text: "txt-body", on: `sur-editor-${short}` } }),
		r(`sur-editor-${short}-edg`, "EDITOR DRESSING", [`alert-${long}-edge`]),
	]),
	r("sur-editor-bqu", "EDITOR DRESSING", ["quote-bg"], { startsAs: "sur-editor-bg" }),
	r("sur-editor-bqu-edg", "EDITOR DRESSING", ["quote-edge"]),
	r("sur-editor-cde", "EDITOR DRESSING", ["code-bg"], { contrast: { text: "txt-body", on: "sur-editor-cde" } }),
	r("txt-link", "EDITOR DRESSING", ["link"], { contrast: { text: "txt-link", on: "sur-editor-bg" } }),
	r("txt-table-hdr", "EDITOR DRESSING", ["table-head"], { contrast: { text: "txt-table-hdr", on: "sur-editor-bg" } }),
	r("sur-button-std", "BUTTONS", ["chars"]),
	r("sur-button-dsb", "BUTTONS", ["chars-off"]),
	r("cdx-main", "THE CODEX LIST", ["codex"], { contrast: { text: "cdx-main", on: "sur-panel-bg" } }),
	r("cdx-icons-rst", "THE CODEX LIST", ["codex-rest"]),
	r("cdx-ring", "THE CODEX LIST", ["codex-ring"]),
];

export const REGION_SECTIONS: readonly RegionSection[] = ["SURFACES", "DECORATION", "TEXT", "ACCENT", "NOTICES", "EDITOR: SELECTION AND FIND", "EDITOR DRESSING", "BUTTONS", "THE CODEX LIST"];

/** What the controls show for each region (decision 191): the descriptive name, lower case as Settings' labels are ("Codex" keeps its capital). The internal `id` stays the key in Copy theme and is each row's tooltip. */
export const REGION_LABELS: Readonly<Record<string, string>> = {
	"sur-panel-bg": "panel background",
	"sur-editor-bg": "editor and card background",
	"sur-raised-bg": "raised surfaces",
	"sur-raised-hvr": "raised surfaces on hover",
	"dec-border": "borders",
	"dec-drag": "drag handles",
	"dec-border-err": "invalid entry border",
	"txt-body": "body text",
	"txt-muted": "muted text",
	"txt-stats": "statistics",
	"txt-heading-sml": "small headings",
	"txt-heading-lib": "library header",
	"txt-data-lbl": "data labels",
	"txt-data-val": "data values",
	"acc-base": "accent",
	"txt-accent": "text on the accent",
	"txt-accent-sc": "text on the chosen shortcode",
	"txt-accent-hst": "text on the chosen history tab",
	"acc-ring-fcs": "focus ring",
	"acc-ring-heat": "heat-map ring",
	"ntc-error": "error notice",
	"ntc-error-edg": "error notice edge and icon",
	"ntc-warning": "warning notice",
	"ntc-warning-edg": "warning notice edge and icon",
	"ntc-information": "information notice",
	"ntc-information-edg": "information notice edge and icon",
	"ntc-success": "success notice",
	"ntc-success-edg": "success notice edge and icon",
	"sur-editor-sel": "selection",
	"sur-editor-isl": "selection when inactive",
	"sur-editor-fmh": "find match",
	"sur-editor-fmh-edg": "find match outline",
	"sur-editor-cmh": "current find match",
	"sur-editor-cmh-edg": "current find match outline",
	"txt-body-emp-bld": "bold",
	"txt-body-emp-itl": "italic",
	"txt-body-emp-bit": "bold italic",
	"sur-editor-note": "note alert",
	"sur-editor-note-edg": "note alert edge",
	"sur-editor-tip": "tip alert",
	"sur-editor-tip-edg": "tip alert edge",
	"sur-editor-imp": "important alert",
	"sur-editor-imp-edg": "important alert edge",
	"sur-editor-warn": "warning alert",
	"sur-editor-warn-edg": "warning alert edge",
	"sur-editor-cau": "caution alert",
	"sur-editor-cau-edg": "caution alert edge",
	"sur-editor-bqu": "block quote background",
	"sur-editor-bqu-edg": "block quote edge",
	"sur-editor-cde": "code background",
	"txt-link": "links",
	"txt-table-hdr": "table headings",
	"sur-button-std": "special-characters button",
	"sur-button-dsb": "special-characters button, disabled",
	"cdx-main": "Codex list",
	"cdx-icons-rst": "Codex icons at rest",
	"cdx-ring": "Codex focus ring",
};
export const SECTION_LABELS: Readonly<Record<RegionSection, string>> = {
	SURFACES: "surfaces",
	DECORATION: "lines and edges",
	TEXT: "text",
	ACCENT: "accent",
	NOTICES: "notices",
	"EDITOR: SELECTION AND FIND": "selection and find",
	"EDITOR DRESSING": "formatting",
	BUTTONS: "buttons",
	"THE CODEX LIST": "the Codex list",
};

/** Six hex digits, lower case, no `#`; `null` when the text isn't one. Accepts a leading `#` and either case; three-digit forms aren't accepted. */
export function parseHex(input: string): string | null {
	const m = /^#?([0-9a-fA-F]{6})$/.exec(input.trim());
	return m ? m[1].toLowerCase() : null;
}

const channel = (v: number): number => {
	const s = v / 255;
	return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string): number => 0.2126 * channel(parseInt(hex.slice(0, 2), 16)) + 0.7152 * channel(parseInt(hex.slice(2, 4), 16)) + 0.0722 * channel(parseInt(hex.slice(4, 6), 16));

/** The WCAG contrast ratio of two colours given as six hex digits. */
export function contrastRatio(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

/** Flags (never blocks): under 4.5:1, or under 3:1 for large text. */
export const contrastFlag = (ratio: number, large = false): boolean => ratio < (large ? 3 : 4.5);
