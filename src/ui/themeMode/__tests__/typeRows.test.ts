import { describe, expect, it } from "vitest";
import { DEFAULT_PROJECT_SETTINGS } from "../../../app/settings";
import { ALL_KEYS, changedKeys, copyThemeText, resolveRow, TYPE_ROWS } from "../typeRows";
import { REGIONS } from "../regions";

const colours = Object.fromEntries(REGIONS.map((r) => [r.id, "a7c080"]));

describe("Copy theme", () => {
	it("writes the theme as Markdown, exactly", () => {
		const text = copyThemeText("Kenny's theme", colours, DEFAULT_PROJECT_SETTINGS, REGIONS.slice(0, 2));
		expect(text).toBe(
			[
				"# Kenny's theme",
				"",
				"## Colours",
				"",
				"### sur-panel-bg",
				"a7c080",
				"",
				"### sur-editor-bg",
				"a7c080",
				"",
				"## Type",
				"",
				"### Interface font",
				"Atkinson Hyperlegible Next",
				"",
				"### Writing font",
				"SN Pro",
				"",
				"### Body",
				"Atkinson Hyperlegible Next, 400, 13 px",
				"",
				"### Body bold",
				"Atkinson Hyperlegible Next, 600, 13 px",
				"",
				"### Small heading",
				"Atkinson Hyperlegible Next, 600, 12 px",
				"",
				"### Hint",
				"Atkinson Hyperlegible Next, 400, 12 px",
				"",
				"### Series name",
				"Sofia Sans, 600, 12 px",
				"",
				"### Novel title",
				"Sofia Sans, 900, 16 px",
				"",
				"### Selected chapter",
				"SN Pro, 300, 22 px",
				"",
				"### Codex list",
				"Atkinson Hyperlegible Next, 400, 16 px",
				"",
				"### Prose",
				"SN Pro, 400, 20 px",
				"",
				...[
					["Title", "Atkinson Hyperlegible Next, 600, 20 px"],
					["Library header", "Atkinson Hyperlegible Next, 600, 12 px"],
					["Placed", "Atkinson Hyperlegible Next, 400, 13 px"],
					["Unplaced", "Atkinson Hyperlegible Next, 400, 13 px"],
					["Data label", "Atkinson Hyperlegible Next, 400, 13 px"],
					["Data", "Atkinson Hyperlegible Next, 400, 13 px"],
					["Data bar", "Atkinson Hyperlegible Next, 700, 14 px"],
					["Context and library fields", "SN Pro, 400, 14 px"],
					["Read-only context fields", "SN Pro, 400, 15 px"],
				].flatMap(([name, value]) => [`### ${name}`, value, ""]),
			].join("\n"),
		);
		expect(text.includes("\r")).toBe(false);
		expect(text.endsWith("\n") && !text.endsWith("\n\n")).toBe(true);
	});
	it("has every region and every row, and Fraunces adds its softness", () => {
		const text = copyThemeText("x", colours, { ...DEFAULT_PROJECT_SETTINGS, typeProseFont: "Fraunces" });
		for (const r of REGIONS) expect(text).toContain(`### ${r.id}\n`);
		for (const row of TYPE_ROWS) expect(text).toContain(`### ${row.copyName}\n`);
		expect(text).toContain("Fraunces, 400, 20 px, softness 0");
	});
});

describe("Apply's keys", () => {
	it("lists only what differs, and only among the theme mode's own keys", () => {
		expect(changedKeys(DEFAULT_PROJECT_SETTINGS, DEFAULT_PROJECT_SETTINGS)).toEqual([]);
		const next = { ...DEFAULT_PROJECT_SETTINGS, typeProseSize: 22, typeWritingFont: "Aleo" as const, codexColour: "aqua" as const, dataColour: "orange" as const };
		expect(changedKeys(next, DEFAULT_PROJECT_SETTINGS).sort()).toEqual(["typeProseSize", "typeWritingFont"]);
		expect(ALL_KEYS).not.toContain("codexColour");
	});
	it("Body bold follows Body's font and size", () => {
		const s = { ...DEFAULT_PROJECT_SETTINGS, typeBodyFont: "Aleo" as const, typeBodySize: 15 };
		const bold = resolveRow(s, TYPE_ROWS.find((r) => r.id === "bodyBold")!);
		expect(bold.family).toBe("Aleo");
		expect(bold.sizePx).toBe(15);
	});
});
