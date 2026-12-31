import { describe, expect, it } from "vitest";
import { REGIONS, REGION_LABELS, contrastFlag, contrastRatio, listedOn, parseHex, shownElsewhere, type SpecimenView } from "../regions";
import { BUILTIN_PALETTE } from "../../../core/palette";
import { DEFAULT_COLOURS, DEFAULT_LINKS } from "../../theme/themeModeDefaults";
import { readFileSync } from "node:fs";
const CSS = readFileSync("src/ui/theme/purposes.css", "utf8");

describe("hex", () => {
	it("takes six digits with or without #, in either case, and nothing else", () => {
		expect(parseHex("a7c080")).toBe("a7c080");
		expect(parseHex("#A7C080")).toBe("a7c080");
		expect(parseHex("  #a7c080 ")).toBe("a7c080");
		for (const bad of ["", "a7c08", "a7c0800", "g7c080", "#a7c", "a7c080ff", "##a7c080"]) expect(parseHex(bad), bad).toBeNull();
	});
});

describe("contrast", () => {
	it("is WCAG's", () => {
		expect(contrastRatio("000000", "ffffff")).toBeCloseTo(21, 0);
		expect(contrastRatio("ffffff", "ffffff")).toBeCloseTo(1, 5);
		expect(contrastFlag(4.4)).toBe(true);
		expect(contrastFlag(4.5)).toBe(false);
		expect(contrastFlag(3.1, true)).toBe(false);
	});
});

describe("the regions", () => {
	it("each name is unique, and every purpose it sets exists", () => {
		const ids = REGIONS.map((x) => x.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const region of REGIONS) for (const p of region.purposes) expect(CSS.includes(`--purpose-${p}:`), `${region.id}: ${p}`).toBe(true);
	});
	it("the scheme-only names have no row", () => {
		for (const id of ["sur-scrim", "dec-shadow", "dec-shadow-mdl"]) expect(REGIONS.some((x) => x.id === id)).toBe(false);
	});
	it("every region has a label, a default colour and a link to the built-in palette's colour of that hex", () => {
		for (const { id } of REGIONS) {
			expect(REGION_LABELS[id], id).toBeTruthy();
			expect(BUILTIN_PALETTE.colours.find((c) => c.name === DEFAULT_LINKS[id])?.hex, id).toBe(DEFAULT_COLOURS[id]);
		}
	});
	it("each side lists only what it draws: the library's rows never on the storytelling side, the history's only while it is open", () => {
		const list = (view: SpecimenView): string[] => REGIONS.filter((x) => listedOn(x, view)).map((x) => x.id);
		const story = list({ side: "storytelling", tab: "novel", history: false });
		const history = list({ side: "storytelling", tab: "novel", history: true });
		const library = list({ side: "storyforge", tab: "novel", history: false });
		for (const id of ["txt-heading-lib", "txt-data-lbl", "txt-data-val", "txt-placed", "txt-unplaced", "prg-fill", "prg-track", "prg-over", "prg-pattern", "prg-on", "cov-empty", "cov-empty-icn"]) {
			expect(story, id).not.toContain(id);
			expect(history, id).not.toContain(id);
			expect(library, id).toContain(id);
		}
		for (const id of ["txt-accent-hst", "acc-ring-heat", "dat-heat", "dat-heat-loss"]) {
			expect(story, id).not.toContain(id);
			expect(history, id).toContain(id);
			expect(library, id).not.toContain(id);
		}
		for (const id of ["dat-bar-chp", "dat-bar-chp-ovr", "txt-stats"]) expect([story.includes(id), library.includes(id)], id).toEqual([true, false]);
		// Editing shares storytelling's panels and chapter, so it lists the same rows and its own tools' colour, which is listed nowhere else.
		const editing = list({ side: "editing", tab: "novel", history: false });
		expect(editing.filter((id) => !story.includes(id))).toEqual(["edt-mark"]);
		expect(story.filter((id) => !editing.includes(id))).toEqual([]);
		expect(library).not.toContain("edt-mark");
		// Every region is listed somewhere.
		expect(new Set([...history, ...editing, ...library]).size).toBe(REGIONS.length);
	});
	it("on the library side a row says which tab draws it when the open one doesn't", () => {
		const row = REGIONS.find((x) => x.id === "txt-placed")!;
		expect(shownElsewhere(row, { side: "storyforge", tab: "novel", history: false })).toBeNull();
		expect(shownElsewhere(row, { side: "storyforge", tab: "codex", history: false })).toBe("shown on the novel tab");
		expect(shownElsewhere(REGIONS.find((x) => x.id === "prg-fill")!, { side: "storyforge", tab: "codex", history: false })).toBe("shown on the series and novel tabs");
		expect(shownElsewhere(row, { side: "storytelling", tab: "codex", history: false })).toBeNull();
	});
});
