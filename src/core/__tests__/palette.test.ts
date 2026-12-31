import { describe, expect, it } from "vitest";
import { BUILTIN_PALETTE, fileNameFor, formatLinked, naturalCompare, paletteProblems, parseLinked, readPalette, resolveLinked, writePalette } from "../palette";

const NORD = `# nord

| hex code | name | description |
|---|---|---|
| 2e3440 | nord0 | background and area colouring |
| #3B4252 | nord1 | elevated |
| 434c5e | nord10 |  |
| 434c5f | nord2 |  |
`;

describe("palettes", () => {
	it("reads headings in any order and case, hex with or without #, natural order, optional description", () => {
		const r = readPalette("# p\n\n| Name | HEX | \n|--|--|\n| a2 | #ABCDEF |\n| a10 | 000000 |\n", "x");
		expect(r.palette.name).toBe("p");
		expect(r.palette.colours.map((c) => [c.name, c.hex, c.description])).toEqual([["a2", "abcdef", ""], ["a10", "000000", ""]]);
		expect(r.extras).toBe(false);
		const n = readPalette(NORD, "x");
		expect(n.palette.colours.map((c) => c.name)).toEqual(["nord0", "nord1", "nord2", "nord10"]);
		expect(n.palette.colours[1].hex).toBe("3b4252");
	});
	it("skips bad rows and lists them, never fixing the file", () => {
		const r = readPalette("# p\n\n| hex | name |\n|-|-|\n| zzzzzz | a |\n| 111111 |  |\n| 222222 | b |\n| 333333 | B |\n", "x");
		expect(r.palette.colours.map((c) => c.name)).toEqual(["b"]);
		expect(r.skipped).toHaveLength(3);
		expect(r.skipped.join(" ")).toMatch(/hex/);
		expect(r.skipped.join(" ")).toMatch(/no name/);
		expect(r.skipped.join(" ")).toMatch(/twice/);
	});
	it("flags more than the maker understands: extra columns, text outside the table", () => {
		expect(readPalette("# p\n\n| hex | name | note |\n|-|-|-|\n| 111111 | a | x |\n", "x").extras).toBe(true);
		expect(readPalette("# p\n\nSome prose.\n\n| hex | name |\n|-|-|\n| 111111 | a |\n", "x").extras).toBe(true);
		expect(readPalette(writePalette({ name: "p", colours: [{ hex: "111111", name: "a", description: "d" }] }), "x").extras).toBe(false);
	});
	it("writes the one form and reads it back the same", () => {
		const p = readPalette(NORD, "x").palette;
		const text = writePalette(p);
		expect(text).toContain("| 2e3440 | nord0 | background and area colouring |");
		expect(readPalette(text, "x").palette).toEqual(p);
	});
	it("blocks saving while a row is bad, naming it", () => {
		expect(paletteProblems([{ hex: "112233", name: "a" }, { hex: "11223", name: "b" }, { hex: "445566", name: "A" }])).toEqual([expect.stringContaining("row 2"), expect.stringContaining("row 3")]);
		expect(paletteProblems([{ hex: "112233", name: "a" }])).toEqual([]);
	});
	it("makes file names once, refusing what Windows can't hold", () => {
		expect(fileNameFor("nord")).toEqual({ file: "nord.md" });
		expect(fileNameFor("a/b: c")).toEqual({ file: "a-b- c.md" });
		expect(fileNameFor("CON")).toHaveProperty("problem");
		expect(fileNameFor("  ")).toHaveProperty("problem");
		expect(fileNameFor("x.")).toEqual({ file: "x.md" });
	});
	it("links: the palette decides while the name exists; the stored hex when it has gone", () => {
		const p = readPalette(NORD, "x").palette;
		expect(formatLinked({ hex: "2e3440", link: "nord0" })).toBe("2e3440 (nord0)");
		expect(parseLinked("2e3440 (nord0)")).toEqual({ hex: "2e3440", link: "nord0" });
		expect(parseLinked("#2E3440")).toEqual({ hex: "2e3440" });
		expect(parseLinked("nope")).toBeNull();
		expect(resolveLinked({ hex: "000000", link: "nord0" }, p)).toEqual({ hex: "2e3440", missing: false });
		expect(resolveLinked({ hex: "000000", link: "gone" }, p)).toEqual({ hex: "000000", missing: true });
		expect(resolveLinked({ hex: "000000" }, p)).toEqual({ hex: "000000", missing: false });
	});
	it("sorts naturally and the built-in has Forge Temper's names", () => {
		expect(["nord10", "nord2", "nord1"].sort(naturalCompare)).toEqual(["nord1", "nord2", "nord10"]);
		expect(BUILTIN_PALETTE.colours.find((c) => c.name === "base-dk00")?.hex).toBe("242422");
	});
});
