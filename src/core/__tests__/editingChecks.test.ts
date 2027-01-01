import { describe, expect, it } from "vitest";
import type { CheckReport } from "../../../shared/checking/report";
import { EDITING_CHECKS, examineChapter, helperFinds, LONG_SENTENCE, REPEAT_WINDOW, runEditingChecks, withDoubled, type OwnCheckId } from "../editingChecks";

const found = (id: OwnCheckId | "doubled", text: string, names: string[] = []): string[] => runEditingChecks(text, names)[id].map((f) => text.slice(f.from, f.to));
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
	it("join Grammar's finds in the order of the text, and give way where both found the same words", () => {
		const at = (from: number, to: number) => ({ from, to });
		expect(withDoubled([at(10, 14), at(30, 34)], [at(0, 7), at(12, 20)])).toEqual([at(0, 7), at(10, 14), at(30, 34)]);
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

describe("sentence openings", () => {
	it("finds three narrated sentences in a row that begin alike, over paragraphs, and not in speech", () => {
		expect(found("openings", "She ran. She hid.\n\n*She* slept. He woke. He rose.")).toEqual(["She", "She", "She"]);
		expect(found("openings", "She ran. She hid. “She slept.” She woke.")).toEqual([]);
	});
});

describe("wordy phrases and clichés", () => {
	it("finds the longest phrase, whatever its capitals and apostrophes, with a shorter way to say it", () => {
		const text = "In spite of the fact that it rained, he nodded his head due to the fact that she spoke.";
		expect(runEditingChecks(text).wordy.map((f) => [text.slice(f.from, f.to), f.note])).toEqual([["In spite of the fact that", "Perhaps: although"], ["nodded his head", "Perhaps: nodded"], ["due to the fact that", "Perhaps: because"]]);
		expect(found("cliches", "At death’s door, as white as a sheet, he avoided it like the plague. A white sheet.")).toEqual(["At death’s door", "as white as a sheet", "avoided it like the plague"]);
	});
});

describe("the chapter's scores", () => {
	it("counts sentences and paragraphs, without the headings", () => {
		const { scores } = examineChapter("# The Harbour\n\nIt rained. Mr. Smith ran home.\n\n***\n\n“Stop!” he said.");
		expect(scores.sentences.map((s) => s.words)).toEqual([2, 4, 3]);
		expect(scores.paragraphs.map((p) => p.words)).toEqual([6, 3]);
		expect(scores.ease).toBeNull(); // too few words
	});
	it("marks five sentences in a row of much the same length, and speech breaks the run", () => {
		const alike = (lengths: number[], speech = -1) => examineChapter(lengths.map((n, i) => (i === speech ? `“Z${words(n)}.”` : `Z${words(n)}.`)).join(" ")).scores.sentences.map((s) => !!s.alike);
		expect(alike([30, 10, 12, 14, 11, 15, 30])).toEqual([false, true, true, true, true, true, false]);
		expect(alike([10, 12, 14, 11])).not.toContain(true);
		expect(alike([10, 12, 14, 11, 15], 2)).not.toContain(true);
	});
});

const OWN = EDITING_CHECKS.filter((c) => !c.helper) as { id: OwnCheckId }[];
describe("every check", () => {
	it("passes over headings, code, comments and link targets", () => {
		const text = "# Just very quietly saw saw\n\n<!-- just very quietly saw saw -->\n\n```\njust very quietly saw saw\n```\n\n[Door](just-very-quietly.md)";
		for (const { id } of OWN) expect(found(id, text), id).toEqual([]);
	});
	it("copes with nothing, and gives places inside the text, in order", () => {
		for (const { id } of OWN) expect(found(id, ""), id).toEqual([]);
		const text = "Æthel just saw þe þe harbour, slowly. The harbour 日本語 🙂 just just slept.\n".repeat(20);
		const finds = runEditingChecks(text);
		for (const { id } of OWN) {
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

describe("homophones", () => {
	it("says what each word means, and what it could be confused with, but not for the most ordinary of a set or a name", () => {
		const text = "She walked threw the door to hear. Reed walked on.";
		const finds = runEditingChecks(text, ["Reed"]).homophones;
		expect(finds.map((f) => text.slice(f.from, f.to))).toEqual(["threw", "hear"]);
		expect(finds[0].note).toBe("threw: tossed · through: in one side and out the other · thorough: complete");
	});
});

describe("what the checking helper's report comes to", () => {
	const at = (text: string, word: string) => ({ from: text.indexOf(word), to: text.indexOf(word) + word.length });
	const empty: CheckReport = { spelling: [], grammar: [], verbs: [], passives: [] };
	it("gives the corrections, and passes over headings and code", () => {
		const text = "# Recieve\n\nHe recieve `teh` it.";
		const spelling = [{ from: 2, to: 9, message: "m", suggestions: ["Receive"] }, { from: 14, to: 21, message: "m", suggestions: ["receive", "relieve"] }, { ...at(text, "teh"), message: "m", suggestions: ["the"] }];
		expect(helperFinds(text, { ...empty, spelling }, null).finds.spelling).toEqual([{ from: 14, to: 21, note: "Perhaps: receive, relieve" }]);
	});
	it("finds the slips in the narration only: not in speech, a thought in italics or a name", () => {
		const text = "She walked in. “He waits,” she said. *Why is he here*, she thought. He opens the door. Will sat.";
		const verbs = (["walked:past", "waits:present", "said:past", "is:present", "thought:past", "opens:present", "Will:future", "sat:past"]).map((v) => ({ ...at(text, v.split(":")[0]), form: v.split(":")[1] as "past" }));
		const report = { ...empty, verbs };
		const words = (tense: "past" | "present" | null) => helperFinds(text, report, tense, ["Will"]).finds.tenses.map((f) => text.slice(f.from, f.to));
		expect(helperFinds(text, report, null, ["Will"]).tense).toBe("past");
		expect(words(null)).toEqual(["opens"]);
		expect(words("present")).toEqual(["walked", "said", "thought", "sat"]);
	});
});
