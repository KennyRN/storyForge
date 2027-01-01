import { describe, expect, it } from "vitest";
import { DEPTH } from "../../../shared/checking/depth";
import { DEPTH_LISTS, formsOf, parseDepthLists } from "../../../shared/checking/depthLists";
import { examineDepth } from "../editingChecks";

const at = (text: string, f: { from: number; to: number }): string => text.slice(f.from, f.to);
const senses = (text: string): string[] => examineDepth(text, ["Jane", "John"]).hits.map((h) => `${h.sense}: ${at(text, h)}`);
const rung = (text: string): string[] => examineDepth(text, ["John"]).nouns.map((n) => `${at(text, n)} ${n.rung}`);

describe("the senses", () => {
	it("finds the words in their other forms, each under its sense", () => {
		expect(senses("The glinting rail was colder than the scent of tar. The bell rang.")).toEqual(["Sight: glinting", "Heat and cold: colder", "Smell: scent", "Sound: rang"]);
	});
	it("counts a filter word apart, never as a sense", () => {
		const text = "She saw the red door. She smelled the tar. The smell stayed.";
		expect(senses(text)).toEqual(["Sight: red", "Smell: smell"]);
		expect(examineDepth(text).filters.map((f) => at(text, f))).toEqual(["saw", "smelled"]);
	});
	it("goes by the words either side where a hint asks it to", () => {
		expect(senses("It was a sound argument, in a light coat, with a ring.")).toEqual([]);
		expect(senses("The sound of it came with the light.")).toEqual(["Sound: sound", "Sight: light"]);
	});
	it("passes over headings, comments and names", () => {
		expect(senses("# The Red Door\n\n<!-- cold -->\n\nHe met Mr Black there.")).toEqual([]);
	});
});

describe("opinion", () => {
	const neutral = (text: string): string[] => examineDepth(text, ["Jane"]).hits.filter((h) => !h.opinion).map((h) => at(text, h));
	it("is a marker in the same sentence", () => {
		expect(neutral("The red door was gaudy. The blue one shone.")).toEqual(["blue", "shone"]);
		expect(neutral("It was too bright. The dark reminded her of home. Was it cold?")).toEqual([]);
	});
	it("knows “like” the verb from “like” the comparison, and “too” from “as well”", () => {
		expect(neutral("The red was like blood.")).toEqual(["red"]);
		expect(neutral("She liked the red.")).toEqual([]);
		expect(neutral("The door was red, too.")).toEqual(["red"]);
	});
});

describe("plain nouns", () => {
	it("climb from bare, to an image, to an opinion", () => {
		expect(rung("John runs to the barn.")).toEqual(["barn 1"]);
		expect(rung("John runs to the barn, its red paint flaking in strips.")).toEqual(["barn 2"]);
		expect(rung("John runs to the barn, its red paint flaking like a sunburn nobody had bothered to treat.")).toEqual(["barn 3"]);
	});
	it("are not bare with a word or a phrase describing them, and count once", () => {
		expect(rung("He left the stone barn. He passed the house with no roof. He saw the barn.")).toEqual(["barn 2", "house 2"]);
		expect(rung("He left by the other door.")).toEqual(["door 1"]);
	});
	it("are left alone in speech and in the tail", () => {
		expect(rung("“Go to the barn,” he said.")).toEqual([]);
		expect(rung(`${plain(DEPTH.openingWords)} He left the barn.`)).toEqual([]);
	});
});

/** Words with nothing in them for any list, in sentences of ten. */
function plain(n: number): string {
	return Array.from({ length: n / 10 }, () => "Then he went on with it, as he had before.").join(" ");
}
/** One sense word, woven into what he does, in every `gap` words. */
const hum = (n: number, gap: number): string => Array.from({ length: n / gap }, () => `He pulled the damp rope. ${plain(gap - 10)} He went on.`).join(" ");
const RICH = Array.from({ length: 50 }, () => "He smelled of tar and the cold red rope creaked.").join(" ");
const BLOCK = " The tallow was rancid. The walls were smoky and brown. The air was musty. The floor was slick and grey.";

describe("placement", () => {
	const flags = (text: string) => examineDepth(text).flags;
	it("says nothing of a rich opening with a low hum after", () => {
		expect(flags(`${RICH} ${hum(1500, 100)}`)).toEqual([]);
	});
	it("flags a run of description late in the tail, with what is new in it", () => {
		const text = `${RICH} ${hum(1000, 100)}${BLOCK} ${hum(500, 100)}`;
		const [flag, ...rest] = flags(text);
		expect(rest).toEqual([]);
		expect(flag).toMatchObject({ kind: "jump", static: true });
		expect(at(text, flag)).toContain("The tallow was rancid");
		expect(flag.fresh).toEqual(expect.arrayContaining(["smell", "“rancid”", "“musty”"]));
		expect(flag.at).toBeGreaterThan(0.6);
	});
	it("doesn't take action for description", () => {
		expect(flags(`${RICH} ${hum(1000, 100)} She ran through the damp grass. Jane gripped the cold rail. They staggered on. ${hum(500, 100)}`).filter((f) => f.static)).toEqual([]);
	});
	it("flags a long silence", () => {
		const [flag, ...rest] = flags(`${RICH} ${hum(300, 100)} ${plain(600)} ${hum(300, 100)}`);
		expect(rest).toEqual([]);
		expect(flag.kind).toBe("silence");
	});
	it("takes the words after a scene break for a new opening", () => {
		const report = examineDepth(`${RICH} ${hum(1000, 100)}\n\n***\n\n${BLOCK} ${RICH}`);
		expect(report.flags).toEqual([]);
		expect(report.breaks).toHaveLength(1);
	});
	it("has nothing to say of an empty chapter", () => {
		expect(examineDepth("# Only a heading\n")).toMatchObject({ words: 0, hits: [], flags: [], windows: [] });
	});
});

describe("the lists", () => {
	it("are read from Markdown, and a new heading under Senses is a new sense", () => {
		const lists = parseDepthLists(`${DEPTH_LISTS.replace("# Filter words", "## Magic\n- hum of power, wardlight\n\n# Filter words")}`);
		expect(lists.senses.find((k) => k.list === "Magic")?.entries.map((e) => e.term)).toEqual(["hum of power", "wardlight"]);
		expect(new Set(lists.senses.map((k) => k.list)).size).toBe(12);
		expect([lists.filters.length, lists.opinion.length, lists.nouns.length, lists.still.length]).toEqual([1, 5, 4, 1]);
	});
	it("find a word's other forms", () => {
		const forms = (w: string) => formsOf(w).map((f) => f.form);
		expect(forms("glint")).toEqual(expect.arrayContaining(["glints", "glinted", "glinting"]));
		expect(forms("grip")).toContain("gripped");
		expect(forms("icy")).toContain("iciest");
		expect(forms("sway")).toContain("swayed");
		expect(formsOf("knife", true).map((f) => f.form)).toEqual(["knife", "knives"]);
	});
});
