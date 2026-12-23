import { describe, expect, it } from "vitest";
import { DEFAULT_PROJECT_SETTINGS } from "../../../app/settings";
import { DEFAULT_COLOURS } from "../../theme/themeModeDefaults";
import { REGIONS } from "../regions";
import { ALL_KEYS, copyThemeText, parseThemeText } from "../typeRows";
import { builtinTheme, chosenTheme, loadThemeFile } from "../../themeRuntime";
import { BUILTIN_PALETTE, readPalette } from "../../../core/palette";
import { ThemeLibrary } from "../../../app/themeLibrary";
import { memoryProject } from "../../../../test/helpers/memoryProject";

const text = (links: Record<string, string> = {}, settings = DEFAULT_PROJECT_SETTINGS, name = "nord") => copyThemeText(name, DEFAULT_COLOURS, settings, REGIONS, { palette: "nord", links });

describe("a theme file", () => {
	it("Copy gives the file's text: frontmatter with the format and the palette, then the colours and the type", () => {
		const t = text({ "sur-panel-bg": "nord0" });
		expect(t.startsWith("---\ntheme-format: 1\npalette: nord\n---\n\n# nord\n")).toBe(true);
		expect(t).toContain("### sur-panel-bg\n242422 (nord0)\n");
		expect(t).toContain("### sur-editor-bg\n2b2e33\n");
		expect(copyThemeText("x", DEFAULT_COLOURS, DEFAULT_PROJECT_SETTINGS)).not.toContain("theme-format"); // without a palette it is the plain Copy
	});
	it("reads back what was written: colours, links and every type value", () => {
		const settings = { ...DEFAULT_PROJECT_SETTINGS, typeProseFont: "Fraunces", typeProseSize: 22, typeInterfaceFont: "Aleo" } as typeof DEFAULT_PROJECT_SETTINGS;
		const parsed = parseThemeText(text({ "sur-panel-bg": "nord0" }, settings), "x", DEFAULT_PROJECT_SETTINGS);
		expect(parsed.name).toBe("nord");
		expect(parsed.palette).toBe("nord");
		expect(parsed.format).toBe(1);
		expect(parsed.colours["sur-panel-bg"]).toEqual({ hex: "242422", link: "nord0" });
		expect(parsed.colours["txt-body"]).toEqual({ hex: "bcaa8d" });
		expect(Object.keys(parsed.colours)).toHaveLength(REGIONS.length);
		expect(parsed.badColours).toEqual([]);
		const back = { ...DEFAULT_PROJECT_SETTINGS, ...parsed.settings } as Record<string, unknown>;
		for (const k of ALL_KEYS) {
			const want = (settings as unknown as Record<string, unknown>)[k];
			expect(JSON.stringify(back[k]), String(k)).toBe(JSON.stringify(want));
		}
	});
	it("the default theme round-trips to the defaults, with 'follow the base font' kept as follow", () => {
		const parsed = parseThemeText(copyThemeText("d", DEFAULT_COLOURS, DEFAULT_PROJECT_SETTINGS, REGIONS, { palette: "Everforest Soft Dark" }), "d", DEFAULT_PROJECT_SETTINGS);
		for (const k of ALL_KEYS) if (k in parsed.settings) expect(JSON.stringify(parsed.settings[k]), String(k)).toBe(JSON.stringify(DEFAULT_PROJECT_SETTINGS[k]));
	});
	it("is forgiving: a bad hex, an unknown section and a missing region don't stop the rest", () => {
		const t = "---\ntheme-format: 1\npalette: p\n---\n\n# p\n\n## Colours\n\n### sur-panel-bg\nzzz\n\n### txt-body\nabcdef\n\n## Whatever\n\nignored\n";
		const parsed = parseThemeText(t, "x", DEFAULT_PROJECT_SETTINGS);
		expect(parsed.badColours).toEqual(["sur-panel-bg"]);
		expect(parsed.colours["txt-body"].hex).toBe("abcdef");
		expect(parsed.colours["sur-editor-bg"]).toBeUndefined();
	});
	it("loads with the palette deciding linked colours, and the stored hex when the name has gone", async () => {
		const { project } = await memoryProject({
			"_backstage/storyforge/palettes/nord.md": "# nord\n\n| hex | name |\n|-|-|\n| 2e3440 | nord0 |\n",
			"_backstage/storyforge/themes/nord.md": text({ "sur-panel-bg": "nord0", "sur-editor-bg": "nord9" }),
		});
		const lib = new ThemeLibrary(project);
		await lib.load();
		const t = loadThemeFile(lib.themes[0], lib, DEFAULT_PROJECT_SETTINGS);
		expect(t.colours["sur-panel-bg"]).toBe("2e3440"); // the palette decides
		expect(t.colours["sur-editor-bg"]).toBe("2b2e33"); // nord9 has gone: the stored hex
		expect(t.missing).toEqual(["sur-editor-bg"]);
		expect(t.paletteMissing).toBe(false);
		const none = loadThemeFile(lib.themes[0], new ThemeLibrary(project), DEFAULT_PROJECT_SETTINGS);
		expect(none.paletteMissing).toBe(true);
		expect(none.colours["sur-panel-bg"]).toBe("242422");
	});
	it("no key means no theme (nothing drawn or written); the built-in by name; a name that finds no file draws the built-in, flagged", async () => {
		const { project } = await memoryProject({ "_backstage/storyforge/themes/nord.md": text() });
		const lib = new ThemeLibrary(project);
		await lib.load();
		expect(chosenTheme(lib, null, DEFAULT_PROJECT_SETTINGS)).toBeNull();
		expect(chosenTheme(lib, "Everforest Soft Dark", DEFAULT_PROJECT_SETTINGS)?.builtin).toBe(true);
		expect(chosenTheme(lib, "themes/nord.md", DEFAULT_PROJECT_SETTINGS)?.name).toBe("nord");
		expect(chosenTheme(lib, "themes/gone.md", DEFAULT_PROJECT_SETTINGS)?.notFound).toBe(true);
		expect(builtinTheme(DEFAULT_PROJECT_SETTINGS).palette).toBe(BUILTIN_PALETTE);
		expect(readPalette("# x\n", "y").palette.name).toBe("x");
	});
});
