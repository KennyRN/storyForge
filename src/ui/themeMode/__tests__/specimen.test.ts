import { describe, expect, it } from "vitest";
import { SPECIMEN_CHAPTER_BODY } from "../specimen/prose";
import { SPECIMEN_NOTES } from "../specimen/codex";

// The specimen's text is a fixed fixture (decision 191): British publishing standards, Kingsley's own words, the italic note last.
describe("the specimen text", () => {
	const body = SPECIMEN_CHAPTER_BODY;
	const prose = body.split("\n\n").filter((p) => !p.startsWith("æ") && !p.startsWith("*This passage"));
	it("uses single quotation marks outermost and double within", () => {
		expect(body).toContain("‘Adventures I have had, and strange ones;");
		expect(body).toContain("“Come!” cries he, “enough of this.");
		for (const p of prose.filter((x) => /^[‘“]/.test(x))) expect(p.startsWith("‘"), p.slice(0, 40)).toBe(true);
		expect(prose.join("\n").match(/“/g)?.length).toBe(2);
	});
	it("has British and Oxford spelling and no full stop after St", () => {
		expect(body).toContain("in high good humour");
		expect(body).toContain("without fear or favour");
		expect(body).toContain("St Edmund’s");
		expect(body).not.toMatch(/\bhumor\b|\bfavor\b|\bSt\. /);
	});
	it("keeps Kingsley's archaic forms and his dashes as spaced en rules", () => {
		expect(body).toContain("quoth");
		expect(body).toContain("thou knowest not friend from foe");
		expect(body).not.toContain("—\n");
		expect(body).toContain("the earls – two fine young lads");
	});
	it("keeps the special-characters line as it was, and ends with the italic note", () => {
		expect(body).toContain("æ Æ œ Œ ð Ð þ Þ ƿ Ƿ ȝ Ȝ ‘ ’ “ ” – — …");
		expect(body.endsWith("\n\n*This passage has been converted from the original to British publishing standards: British spelling, single quotation marks and the punctuation of New Hart’s Rules.*")).toBe(true);
		expect(body).not.toMatch(/\n\n\n/);
	});
	it("quotes in the Codex entries are single", () => {
		for (const n of SPECIMEN_NOTES) expect(n.body, n.name).not.toMatch(/[“”]/);
	});
});
