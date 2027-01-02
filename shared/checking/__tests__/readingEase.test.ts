import { describe, expect, it } from "vitest";
import { EASE_WORDS, readingEase, syllables } from "../readingEase";

describe("syllables", () => {
	it("counts them as they are said", () => {
		const words: Record<number, string> = {
			1: "the made whole walked makes times through strength fire asked large voice seemed turned clothes dark passed breathed knees",
			2: "walking table being quiet lion ruin wanted special boxes wishes safely people science poem something purple story river copper",
			3: "another idea radio region yesterday suddenly quietly library area serious curious obvious carefully everything different",
			4: "information conversation experience material ordinary necessary",
		};
		for (const [n, list] of Object.entries(words)) for (const word of list.split(" ")) expect(syllables(word), word).toBe(Number(n));
		expect(syllables("well-known")).toBe(2);
		expect(syllables("Ælfric’s")).toBe(2);
		expect(syllables("日本語")).toBe(1);
	});
});

describe("Reading Ease", () => {
	const text = (word: string, n = EASE_WORDS): string[] => Array.from({ length: n }, () => word);
	it("is Flesch's sum, in whole numbers, with its words and rough age", () => {
		// 206.835 - 1.015 × 10 - 84.6 × 1.5
		expect(readingEase([...text("cat", 50), ...text("table", 50)], 10)).toEqual({ score: 70, label: "Fairly Easy", age: "12 to 13" });
	});
	it("stays from 0 to 100, and says nothing of a few words", () => {
		expect(readingEase(text("cat"), 50)?.score).toBe(100);
		expect(readingEase(text("information"), 1)).toMatchObject({ score: 0, label: "Very Hard" });
		expect(readingEase(text("cat", EASE_WORDS - 1), 10)).toBeNull();
		expect(readingEase([], 0)).toBeNull();
	});
});
