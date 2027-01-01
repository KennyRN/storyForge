import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { parseProseFile } from "../../../shared/saving/proseFile";
import { cyclePoints } from "../cyclingGuide";
import { countWords } from "../wordCount";

const words = (n: number): string => Array.from({ length: n }, () => "word").join(" ");
/** The line numbers (from 1) the guide draws under. */
const lines = (text: string, every: number): number[] => cyclePoints(text, every).map((p) => text.slice(0, p).split("\n").length);

describe("where the cycling guide falls", () => {
	it("nothing in an empty chapter, or before the first multiple", () => {
		expect(cyclePoints("", 300)).toEqual([]);
		expect(cyclePoints(words(299), 300)).toEqual([]);
	});

	it("at the end of the paragraph that reaches it, exactly on the multiple included", () => {
		expect(cyclePoints(words(500), 500)).toEqual([words(500).length]);
		expect(lines(`${words(499)}\n\n${words(10)}\n\n${words(480)}\n\n${words(20)}`, 500)).toEqual([3, 7]);
	});

	it("one line for a paragraph that passes several", () => {
		expect(lines(`${words(1700)}\n\n${words(300)}`, 500)).toEqual([1, 3]);
	});

	it("leaves comments out, on one line, over several, and never closed", () => {
		expect(lines(`${words(4)} <!-- ${words(9)} -->\n${words(1)}`, 5)).toEqual([2]);
		expect(lines(`${words(4)} <!-- a\n${words(9)}\nb --> end\n${words(1)}`, 5)).toEqual([3]);
		expect(lines(`${words(3)}\n<!-- ${words(2)}`, 5)).toEqual([2]);
		expect(lines("one<!--\n-->joined two\nthree", 2)).toEqual([2]); // "onejoined" is one word, as in the count
	});

	it("agrees with the chapter's word count, at every paragraph of every fixture", () => {
		const files: string[] = [];
		const walk = (dir: string): void => {
			for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
				const p = path.join(dir, e.name);
				if (e.isDirectory()) walk(p);
				else if (e.name.endsWith(".md")) files.push(p);
			}
		};
		walk(path.join(__dirname, "../../../test/fixtures"));
		let counted = 0;
		const tricky = `${words(3)} — a--b 1990–95 …\n> [!note]\n> quoted words\n\n\`\`\`\ncode <!-- in\nside --> here\n\`\`\`\n[^1]: a footnote\n| a | b |\n|---|---|\n| c | d |`;
		for (const body of [tricky, ...files.map((f) => parseProseFile(fs.readFileSync(f, "utf8")).body.replace(/\r\n?/g, "\n"))]) {
			if (body.startsWith("---")) continue; // countWords would read it as frontmatter
			const total = countWords(body);
			counted += total;
			// A line for the last word, and none for one word more: the running count ends on the chapter's.
			if (total > 0) expect(cyclePoints(body, total)).toHaveLength(1);
			expect(cyclePoints(body, total + 1)).toEqual([]);
		}
		expect(counted).toBeGreaterThan(100);
	});
});
