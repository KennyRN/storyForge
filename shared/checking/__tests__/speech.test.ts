import { describe, expect, it } from "vitest";
import { HOMOPHONE_WORDS, homophoneNote } from "../homophones";
import { touches } from "../report";
import { speechRanges } from "../speech";

const speech = (text: string): string[] => speechRanges(text).map(([a, b]) => text.slice(a, b));

describe("speech", () => {
	it("is found in every kind of quotation mark", () => {
		expect(speech("“I go,” she said, “now.”")).toEqual(["“I go,”", "“now.”"]);
		expect(speech('"I go," she said.')).toEqual(['"I go,"']);
		expect(speech("‘I don’t know the boys’ names,’ she said. ‘Do you?’")).toEqual(["‘I don’t know the boys’ names,’", "‘Do you?’"]);
		expect(speech("'I don't know,' she said.")).toEqual(["'I don't know,'"]);
	});
	it("runs to the paragraph's end when it isn't closed, and no further", () => {
		expect(speech("“It goes on\n\nShe walked.")).toEqual(["“It goes on"]);
	});
	it("an apostrophe opens nothing", () => {
		expect(speech("’Twas late. ‘Twas dark. The boys’ boat didn't move, nor Jess' dog.")).toEqual([]);
	});
});

describe("homophones", () => {
	it("every entry names its word first, with a meaning for each", () => {
		for (const word of HOMOPHONE_WORDS) {
			const parts = homophoneNote(word)!.split(" · ");
			expect(parts[0].toLowerCase().replace("’", "'").startsWith(`${word}: `), word).toBe(true);
			expect(parts.length, word).toBeGreaterThan(1);
			for (const p of parts) expect(p).toMatch(/^[\p{L}’]+: \S/u);
		}
	});
	it("takes either apostrophe and any case", () => {
		expect(homophoneNote("It’s")).toBe(homophoneNote("it's"));
		expect(homophoneNote("to")).toBeNull();
	});
});

it("touches finds an overlap, and not a neighbour", () => {
	const spans = [[2, 4], [8, 10]] as const;
	expect([[0, 2], [3, 5], [4, 8], [9, 12], [10, 12]].map(([a, b]) => touches(spans, a, b))).toEqual([false, true, false, true, false]);
});
