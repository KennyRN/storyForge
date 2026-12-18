import { describe, expect, it } from "vitest";
import { REGIONS, contrastFlag, contrastRatio, parseHex } from "../regions";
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
});
