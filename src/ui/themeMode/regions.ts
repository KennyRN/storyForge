/**
 * The colour regions of the theme mode (Brief 25, Appendix A, decisions 182 and 184): Kenny's own names, in his six sections and his order, each
 * setting one or several of today's purposes (`--purpose-<name>`). The scheme-only names (`sur-scrim`, `dec-shadow`, `dec-shadow-mdl`) have no
 * row and are never copied. Each section of the theme mode lists only the regions it draws (Kenny, 23 and 30 December 2026); every region is copied and
 * saved whichever section is showing.
 */
import type { Face, ForgeTab } from "../model";

export type RegionSection = "the editing tools" | "background" | "text" | "data" | "accent" | "selection and find" | "formatting" | "user interface" | "the Codex list" | "notices" | "alerts";

export interface Region {
	/** Kenny's name, used as written (row label and Copy theme). */
	id: string;
	section: RegionSection;
	/** The purposes it sets, without the `--purpose-` prefix. */
	purposes: readonly string[];
	/** Whether the storytelling side draws it: always, never, or only while the history is open in the centre. */
	story: boolean | "history";
	/** The editing side draws it and the storytelling side doesn't (its tools). Everything the storytelling side draws, editing draws too: they share their panels and the chapter. */
	editing?: true;
	/** The library side's tabs that draw it (none: it isn't listed on the library side). */
	library: readonly ForgeTab[];
	/** Added after 1.14.0: a theme saved before then has no value for it, and the project's settings go on drawing it. */
	since?: true;
	/** Where the starting value comes from instead of the purpose's own: another region's value (the block-quote fill starts at the editor's background). */
	startsAs?: string;
	/** The contrast to report: this text on that region's colour (or, for a fill, the body text on it). */
	contrast?: { text: string; on: string; large?: boolean };
}

const ALL_TABS: readonly ForgeTab[] = ["archive", "codex", "series", "novel"];
const r = (id: string, section: RegionSection, purposes: string[], extra: Partial<Region> = {}): Region => ({ id, section, purposes, story: true, library: ALL_TABS, ...extra });
const LIBRARY = { story: false } as const;
const STORY = { library: [] } as const;
const HISTORY = { story: "history", library: [] } as const;
const NEW = { since: true } as const;
const OVERVIEWS: readonly ForgeTab[] = ["series", "novel"];

export const REGIONS: readonly Region[] = [
	// ---- the colours tab (decision 194: regrouped on screen; the internal names don't change)
	r("sur-panel-bg", "background", ["panel-bg"]),
	r("sur-editor-bg", "background", ["editor-bg", "length-rail"]),
	r("txt-body", "text", ["text"], { contrast: { text: "txt-body", on: "sur-editor-bg" } }),
	r("txt-muted", "text", ["text-muted"], { contrast: { text: "txt-muted", on: "sur-editor-bg" } }),
	r("txt-stats", "text", ["stats"], { ...STORY, contrast: { text: "txt-stats", on: "sur-panel-bg" } }),
	r("txt-heading-sml", "text", ["small-heading"], { contrast: { text: "txt-heading-sml", on: "sur-panel-bg" } }),
	r("txt-heading-lib", "text", ["library-header"], { ...LIBRARY, library: ["archive", "series", "novel"], contrast: { text: "txt-heading-lib", on: "sur-panel-bg" } }),
	r("txt-data-lbl", "text", ["data-label"], { ...LIBRARY, library: OVERVIEWS, contrast: { text: "txt-data-lbl", on: "sur-panel-bg" } }),
	r("txt-data-val", "text", ["data-value"], { ...LIBRARY, library: OVERVIEWS, contrast: { text: "txt-data-val", on: "sur-panel-bg" } }),
	r("txt-placed", "text", ["placed"], { ...LIBRARY, ...NEW, library: ["novel"], contrast: { text: "txt-placed", on: "sur-editor-bg" } }),
	r("txt-unplaced", "text", ["unplaced"], { ...LIBRARY, ...NEW, library: ["novel"], contrast: { text: "txt-unplaced", on: "sur-panel-bg" } }),
	r("acc-base", "accent", ["accent"]),
	r("txt-accent", "accent", ["text-on-accent"], { contrast: { text: "txt-accent", on: "acc-base" } }),
	r("txt-accent-sc", "accent", ["text-on-accent-shortcode"], { contrast: { text: "txt-accent-sc", on: "acc-base" } }),
	r("txt-accent-hst", "accent", ["text-on-accent-history"], { ...HISTORY, contrast: { text: "txt-accent-hst", on: "acc-base" } }),
	r("acc-ring-fcs", "accent", ["focus-ring"]),
	r("acc-ring-heat", "accent", ["heat-ring"], HISTORY),
	r("sur-editor-sel", "selection and find", ["selection"], { contrast: { text: "txt-body", on: "sur-editor-sel" } }),
	r("sur-editor-isl", "selection and find", ["selection-inactive"], { contrast: { text: "txt-body", on: "sur-editor-isl" } }),
	r("sur-editor-fmh", "selection and find", ["find-match"], { ...STORY, contrast: { text: "txt-body", on: "sur-editor-fmh" } }),
	r("sur-editor-fmh-edg", "selection and find", ["find-match-outline"], STORY),
	r("sur-editor-cmh", "selection and find", ["find-current-fill"], { ...STORY, contrast: { text: "txt-body", on: "sur-editor-cmh" } }),
	r("sur-editor-cmh-edg", "selection and find", ["find-current"], STORY),
	r("txt-body-emp-bld", "formatting", ["emphasis-bold"], { contrast: { text: "txt-body-emp-bld", on: "sur-editor-bg" } }),
	r("txt-body-emp-itl", "formatting", ["emphasis-italic"], { contrast: { text: "txt-body-emp-itl", on: "sur-editor-bg" } }),
	r("txt-body-emp-bit", "formatting", ["emphasis-bold-italic"], { contrast: { text: "txt-body-emp-bit", on: "sur-editor-bg" } }),
	r("sur-editor-bqu", "formatting", ["quote-bg"], { startsAs: "sur-editor-bg" }),
	r("sur-editor-bqu-edg", "formatting", ["quote-edge"]),
	r("sur-editor-cde", "formatting", ["code-bg"], { contrast: { text: "txt-body", on: "sur-editor-cde" } }),
	r("txt-link", "formatting", ["link"], { contrast: { text: "txt-link", on: "sur-editor-bg" } }),
	r("txt-table-hdr", "formatting", ["table-head"], { contrast: { text: "txt-table-hdr", on: "sur-editor-bg" } }),
	r("sur-raised-bg", "user interface", ["raised-bg"], { contrast: { text: "txt-body", on: "sur-raised-bg" } }),
	r("sur-raised-hvr", "user interface", ["raised-hover"]),
	r("dec-border", "user interface", ["border"]),
	r("dec-drag", "user interface", ["decoration"]),
	r("dec-border-err", "user interface", ["trouble"]),
	// The data colours (Brief 27 §4, with Brief 29's five progress-bar regions, which stand for its `dat-bar`, `dat-bar-rail` and `dat-bar-txt`).
	r("prg-fill", "data", ["progress-fill", "data-fill"], { ...LIBRARY, ...NEW, library: OVERVIEWS }),
	r("prg-track", "data", ["progress-track", "data-frame"], { ...LIBRARY, ...NEW, library: OVERVIEWS }),
	r("prg-over", "data", ["progress-over"], { ...LIBRARY, ...NEW, library: OVERVIEWS }),
	r("prg-pattern", "data", ["progress-over-pattern"], { ...LIBRARY, ...NEW, library: OVERVIEWS }),
	r("prg-on", "data", ["on-progress", "text-on-data"], { ...LIBRARY, ...NEW, library: ["novel"], contrast: { text: "prg-on", on: "prg-fill" } }),
	r("dat-track", "data", ["bar-track"], { ...HISTORY, ...NEW, library: OVERVIEWS }),
	r("dat-bar-chp", "data", ["length-bar"], { ...STORY, ...NEW }),
	r("dat-bar-chp-ovr", "data", ["length-over"], { ...STORY, ...NEW }),
	r("dat-heat", "data", ["heat-base"], { ...HISTORY, ...NEW }),
	r("dat-heat-loss", "data", ["heat-loss-d"], { ...HISTORY, ...NEW }),
	r("cov-empty", "data", ["cover-empty"], { ...LIBRARY, ...NEW, library: OVERVIEWS }),
	r("cov-empty-icn", "data", ["cover-empty-icon"], { ...LIBRARY, ...NEW, library: OVERVIEWS }),
	r("cdx-main", "the Codex list", ["codex"], { library: ["archive", "codex"], contrast: { text: "cdx-main", on: "sur-panel-bg" } }),
	r("cdx-icons-rst", "the Codex list", ["codex-rest"]),
	r("cdx-ring", "the Codex list", ["codex-ring"]),
	// ---- the notices tab: the four notices, then the five alerts (moved from formatting)
	...(["error", "warning", "information", "success"] as const).flatMap((k) => [
		r(`ntc-${k}`, "notices", [`notice-${k}-fill`], { contrast: { text: "txt-body", on: `ntc-${k}` } }),
		r(`ntc-${k}-edg`, "notices", [`notice-${k}-edge`]),
	]),
	...(
		[
			["note", "note"],
			["tip", "tip"],
			["imp", "important"],
			["warn", "warning"],
			["cau", "caution"],
		] as const
	).flatMap(([short, long]) => [
		r(`sur-editor-${short}`, "alerts", [`alert-${long}-fill`], { contrast: { text: "txt-body", on: `sur-editor-${short}` } }),
		r(`sur-editor-${short}-edg`, "alerts", [`alert-${long}-edge`]),
	]),
	// ---- the editing side's tools, first on its colours tab
	r("edt-mark", "the editing tools", ["edit-mark"], { ...LIBRARY, ...NEW, library: [], editing: true }),
];

/** The colours tab's groups, in order; the notices tab's follow. */
export const REGION_SECTIONS: readonly RegionSection[] = ["the editing tools", "background", "text", "accent", "selection and find", "formatting", "user interface", "data", "the Codex list"];
export const NOTICE_SECTIONS: readonly RegionSection[] = ["notices", "alerts"];

/** What the controls show for each region (decision 191): the descriptive name, lower case as Settings' labels are ("Codex" keeps its capital). The internal `id` stays the key in Copy theme and is each row's tooltip. */
export const REGION_LABELS: Readonly<Record<string, string>> = {
	"edt-mark": "underline beneath finds",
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
	"txt-placed": "placed chapters",
	"txt-unplaced": "unplaced chapters",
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
	"prg-track": "progress bar track",
	"prg-fill": "progress bar fill",
	"prg-over": "progress bar past its target",
	"prg-pattern": "progress bar stripes",
	"prg-on": "name on a progress bar",
	"dat-track": "empty bars and squares",
	"dat-bar-chp": "chapter length bar",
	"dat-bar-chp-ovr": "chapter length bar past its target",
	"dat-heat": "heat map, words gained",
	"dat-heat-loss": "heat map, words lost",
	"cov-empty": "empty cover",
	"cov-empty-icn": "empty cover icon",
	"cdx-main": "Codex list",
	"cdx-icons-rst": "Codex icons at rest",
	"cdx-ring": "Codex focus ring",
};
export const SECTION_LABELS: Readonly<Record<RegionSection, string>> = {
	"the editing tools": "the editing tools",
	background: "background",
	text: "text",
	data: "data",
	accent: "accent",
	"selection and find": "selection and find",
	formatting: "formatting",
	"user interface": "user interface",
	"the Codex list": "the Codex list",
	notices: "notices",
	alerts: "alerts",
};

/** What the theme mode is showing: the section (a side of the app), the library side's tab, and whether the history is open in the centre. */
export interface SpecimenView {
	side: Face;
	tab: ForgeTab;
	history: boolean;
}
/** Whether a section lists a region: only what that side draws. The history's own regions are listed while it is open. */
export const listedOn = (region: Pick<Region, "story" | "library" | "editing">, view: SpecimenView): boolean =>
	view.side === "storyforge" ? region.library.length > 0 : region.story === true || (region.story === "history" && view.history) || (view.side === "editing" && !!region.editing);
/** On the library side, where to look for a region the tab in view doesn't draw ("shown on the novel tab"), or null when it is on show. */
export function shownElsewhere(region: Pick<Region, "library">, view: SpecimenView): string | null {
	if (view.side !== "storyforge" || region.library.includes(view.tab)) return null;
	const tabs = region.library;
	return `shown on the ${tabs.length > 1 ? `${tabs.slice(0, -1).join(", ")} and ${tabs[tabs.length - 1]} tabs` : `${tabs[0]} tab`}`;
}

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
