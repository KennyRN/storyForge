import { describe, expect, it } from "vitest";
import { parseMarkdown } from "../markdownTree";
import { tableGrids } from "../tables";

const grids = (text: string) => tableGrids(parseMarkdown(text), text, (t) => ({ kind: t.startsWith("http") ? "live" : "muted" }));
const words = (text: string) => grids(text).map((g) => g.rows.map((r) => r.map((c) => c.pieces.map((p) => p.text).join(""))));

describe("a table's grid", () => {
	it("has the heading row, then the rest, with the pipes and the alignment row gone; its lines are whole", () => {
		const t = "before\n\n| a | b |\n| :- | -: |\n| 1 | 2 |\n\nafter";
		expect(words(t)).toEqual([[["a", "b"], ["1", "2"]]]);
		expect(t.slice(grids(t)[0].from, grids(t)[0].to)).toBe("| a | b |\n| :- | -: |\n| 1 | 2 |");
		expect(grids(t)[0].align).toEqual(["left", "right"]);
	});
	it("empty, missing and extra cells keep the columns in line, with or without the outer pipes", () => {
		expect(words("| a | b | c |\n|-|:-:|-|\n| 1 |  | 3 |\n| 1 |\n| 1 | 2 | 3 | 4 |")).toEqual([[["a", "b", "c"], ["1", "", "3"], ["1", "", ""], ["1", "2", "3"]]]);
		expect(words("a | b\n--- | ---\n1 | 2")).toEqual([[["a", "b"], ["1", "2"]]]);
	});
	it("a cell's formatting is drawn without its markers", () => {
		const t = "| **b** *i* ***bi*** ~~s~~ `c` [l](https://x.org) \\| |\n|-|\n| x |";
		const cell = grids(t)[0].rows[0][0];
		expect(cell.pieces.filter((p) => p.cls).map((p) => [p.text, p.cls.split(" ").sort().join(" ")])).toEqual([["b", "sf-strong"], ["i", "sf-em"], ["bi", "sf-em sf-strong"], ["s", "sf-strike"], ["c", "sf-code"], ["l", "sf-link sf-link-live"]]);
		expect(cell.pieces.map((p) => p.text).join("")).toBe("b i bi s c l |");
		expect(cell.pieces.find((p) => p.target)?.target).toBe("https://x.org");
	});
	it("a click's place is the end of the cell's own text", () => {
		const t = "x\n\n| one | two |\n|-|-|\n| three | four |";
		const g = grids(t)[0];
		expect(g.rows.flat().map((c) => t.slice(0, g.from + c.end).split(/[| ]+/).pop())).toEqual(["one", "two", "three", "four"]);
	});
	it("a table in a quote or a list, and pipes that aren't a table, are left alone", () => {
		expect(grids("> | a |\n> |-|\n> | 1 |")).toEqual([]);
		expect(grids("| not | a table |")).toEqual([]);
	});
});
