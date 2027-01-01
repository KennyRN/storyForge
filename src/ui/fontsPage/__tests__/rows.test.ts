import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_PROJECT_SETTINGS, FORMATTING_DEFAULTS, FORMATTING_KEYS } from "../../../app/settings";
import { FONT_FAMILIES } from "../../../core/fontFamilies";
import { TEMPER_COLOURS, isFormattingColour, temperColour } from "../../../core/temperColours";
import { COLOUR_ROWS, PAGE_KEYS, RESET_KEYS, TYPE_ROWS, changedKeys, resolveRow, rowKeys } from "../rows";

const row = (label: string) => TYPE_ROWS.find((r) => r.label === label)!;
const family = (label: string, settings = DEFAULT_PROJECT_SETTINGS) => resolveRow(settings, row(label)).family;

describe("the Fonts page's rows", () => {
	it("everything starts in SN Pro, except the left sidebar: Sofia Sans, with the Codex list semi-condensed", () => {
		for (const label of ["Prose", "Body", "Body Bold", "Small Heading", "Hint"]) expect(family(label), label).toBe("SN Pro");
		for (const label of ["Series Name", "Novel Title", "Selected Chapter", "Stats and Other Text"]) expect(family(label), label).toBe("Sofia Sans");
		expect(family("Codex List")).toBe("Sofia Sans Semi Condensed");
	});

	it("each font is set on its own: changing one row's font moves no other, but for Body Bold, which is Body's", () => {
		for (const r of TYPE_ROWS) {
			const key = rowKeys(r).find((k) => k.endsWith("Font"));
			if (!key) continue;
			const s = { ...DEFAULT_PROJECT_SETTINGS, [key]: "Aleo" };
			expect(TYPE_ROWS.filter((o) => resolveRow(s, o).family === "Aleo").map((o) => o.label)).toEqual(r.label === "Body" ? ["Body", "Body Bold"] : [r.label]);
		}
	});

	it("a font chosen before (a base font that no row lists now) still shows, and Reset puts it back", () => {
		const s = { ...DEFAULT_PROJECT_SETTINGS, typeInterfaceFont: "Aleo" as const, typeWritingFont: "Courier Prime" as const };
		expect([family("Body", s), family("Prose", s), family("Series Name", s)]).toEqual(["Aleo", "Courier Prime", "Sofia Sans"]);
		expect(RESET_KEYS).toEqual(expect.arrayContaining(["typeInterfaceFont", "typeWritingFont"]));
	});

	it("Atkinson can't be picked", () => {
		expect(FONT_FAMILIES.filter((f) => /atkinson/i.test(f))).toEqual([]);
	});

	it("each formatting colour has one row, and Reset covers every key on the page and the library's text styles", () => {
		expect(COLOUR_ROWS.map((r) => r.key)).toEqual([...FORMATTING_KEYS]);
		for (const key of PAGE_KEYS) expect(RESET_KEYS, key).toContain(key);
		expect(RESET_KEYS).toContain("typeTitleFont");
		for (const key of ["storyKind", "typingSmartPunctuation", "typewriterLine"]) expect(RESET_KEYS).not.toContain(key);
	});

	it("only what changed is written", () => {
		const s = { ...DEFAULT_PROJECT_SETTINGS, typeProseSize: 22, linkColour: "flash-b01" as const, storyKind: "standalone" as const };
		expect([...changedKeys(s, DEFAULT_PROJECT_SETTINGS)].sort()).toEqual(["linkColour", "typeProseSize"]);
	});
});

describe("Forge: Temper's colours", () => {
	it("are exactly the theme's own, without the notification colours", () => {
		const css = readFileSync("src/ui/theme/forge-temper.css", "utf8");
		const names = [...css.matchAll(/^\s*--([a-z]+-[a-z0-9_]+):\s*#/gm)].map((m) => m[1]).filter((n) => !n.startsWith("notification-"));
		expect([...TEMPER_COLOURS].sort()).toEqual([...new Set(names)].sort());
	});

	it("the defaults are what theme/purposes.css draws", () => {
		const temper = readFileSync("src/ui/theme/forge-temper.css", "utf8");
		const purposes = readFileSync("src/ui/theme/purposes.css", "utf8");
		const at = (css: string, name: string): string | undefined => new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim();
		const drawn = (name: string): string => {
			let value = at(purposes, name) ?? at(temper, name) ?? "";
			for (let m = /^var\(--([a-z0-9_-]+)\)$/.exec(value); m && !(TEMPER_COLOURS as readonly string[]).includes(m[1]); m = /^var\(--([a-z0-9_-]+)\)$/.exec(value)) value = at(purposes, m[1]) ?? at(temper, m[1]) ?? "";
			return value;
		};
		const expected = { boldColour: "emphasis-bold", italicColour: "emphasis-italic", boldItalicColour: "emphasis-bold-italic", linkColour: "link", quoteEdgeColour: "quote-edge", codeColour: "code-bg", tableHeadingColour: "table-head" } as const;
		for (const [key, purpose] of Object.entries(expected)) expect(drawn(`purpose-${purpose}`), key).toBe(`var(--${FORMATTING_DEFAULTS[key as keyof typeof expected]})`);
		expect(drawn("purpose-editor-bg")).toBe(`var(--${FORMATTING_DEFAULTS.quoteColour})`); // a quote has no fill of its own until one is chosen: it shows the editor's
		expect(drawn("purpose-stats")).toBe("var(--blue-an00)");
	});

	it("an older build's words still draw what they drew", () => {
		expect(["text", "yellow", "aqua", "blue", "orange", "purple"].map((w) => isFormattingColour(w) && temperColour(w))).toEqual(["text-dk00", "amber-tn01", "flash-b01", "blue-an00", "flash-a01", "flash-d01"]);
		for (const bad of ["red", "green", "constructor", "notification-error", 4, null]) expect(isFormattingColour(bad), String(bad)).toBe(false);
	});
});
