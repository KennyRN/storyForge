import { describe, expect, it } from "vitest";
import { EDITING_CHECKS, LONG_SENTENCE, REPEAT_WINDOW, runEditingChecks, type EditingCheckId } from "../editingChecks";

const found = (id: EditingCheckId, text: string, names: string[] = []): string[] => runEditingChecks(text, names)[id].map((f) => text.slice(f.from, f.to));
const words = (n: number, word = "zq"): string => Array.from({ length: n }, (_, i) => `${word}${i}`).join(" ");

describe("repeated words", () => {
	it("lists every use of a word that has another close by, whatever its case or possessive", () => {
		expect(found("repeats", "The lantern swung. Lantern light fell on the lantern’s hook.")).toEqual(["lantern", "Lantern", "lantern’s"]);
	});
	it("only within the window", () => {
		expect(found("repeats", `lantern ${words(REPEAT_WINDOW - 1)} lantern`)).toHaveLength(2);
		expect(found("repeats", `lantern ${words(REPEAT_WINDOW)} lantern`)).toEqual([]);
	});
	it("leaves out common words, short words and the project's names", () => {
		expect(found("repeats", "She would, would she? The sea, the sea.")).toEqual([]);
		expect(found("repeats", "Hereward stood. Hereward’s men stood.", ["Hereward the Wake"])).toEqual(["stood", "stood"]);
	});
});

describe("doubled words", () => {
	it("finds a word twice in a row, through emphasis, but not across punctuation or a line", () => {
		expect(found("doubled", "He took the the rope and *the* the oar.")).toEqual(["the the", "the* the"]);
		expect(found("doubled", "No, no. Down\n\ndown they went.")).toEqual([]);
	});
	it("text that is passed over doesn't bring its neighbours together", () => {
		expect(found("doubled", "the `x` the, the <!-- note --> the")).toEqual([]);
	});
});

describe("filler and filter words", () => {
	it("finds words and phrases, in the order of the text", () => {
		expect(found("fillers", "He began to run, sort of. It was just very cold.")).toEqual(["began to", "sort of", "just", "very"]);
		expect(found("filters", "She could hear rain and saw the light.")).toEqual(["could hear", "saw"]);
	});
	it("'rather than' is a comparison, not a filler", () => {
		expect(found("fillers", "Rather than wait, he was rather brisk.")).toEqual(["rather"]);
	});
});

describe("adverbs", () => {
	it("finds words ending in -ly, not the ones that aren't adverbs", () => {
		expect(found("adverbs", "Slowly, the early family fly walked quietly in July.")).toEqual(["Slowly", "quietly"]);
	});
	it("leaves names out: a capital in mid-sentence, or one the project knows", () => {
		expect(found("adverbs", "He met Emily. “Quickly!”")).toEqual(["Quickly"]);
		expect(found("adverbs", "Emily left.", ["Emily"])).toEqual([]);
	});
});

describe("long sentences", () => {
	it("finds a sentence at the limit, from its first word to its stop, with its length", () => {
		const long = `${words(LONG_SENTENCE)}.`;
		const text = `Short one. Z${long} Another.`;
		expect(runEditingChecks(text).long).toEqual([{ from: 11, to: 11 + 1 + long.length, words: LONG_SENTENCE }]);
		expect(found("long", `${words(LONG_SENTENCE - 1)}.`)).toEqual([]);
	});
	it("a title doesn't end a sentence, nor does speech that runs on", () => {
		const half = words(LONG_SENTENCE / 2);
		expect(found("long", `${half} Mr. Smith ${half}.`)).toHaveLength(1);
		expect(found("long", `“${half}!” he said ${half}.`)).toHaveLength(1);
		expect(found("long", `“${half}!” He said ${half}.`)).toEqual([]);
	});
});

describe("every check", () => {
	it("passes over headings, code, comments and link targets", () => {
		const text = "# Just very quietly saw saw\n\n<!-- just very quietly saw saw -->\n\n```\njust very quietly saw saw\n```\n\n[Door](just-very-quietly.md)";
		for (const { id } of EDITING_CHECKS) expect(found(id, text), id).toEqual([]);
	});
	it("copes with nothing, and gives places inside the text, in order", () => {
		for (const { id } of EDITING_CHECKS) expect(found(id, ""), id).toEqual([]);
		const text = "Æthel just saw þe þe harbour, slowly. The harbour 日本語 🙂 just just slept.\n".repeat(20);
		const finds = runEditingChecks(text);
		for (const { id } of EDITING_CHECKS) {
			let last = -1;
			for (const f of finds[id]) {
				expect(f.from).toBeGreaterThanOrEqual(last);
				expect(f.to).toBeGreaterThan(f.from);
				expect(f.to).toBeLessThanOrEqual(text.length);
				last = f.from;
			}
		}
	});
});
