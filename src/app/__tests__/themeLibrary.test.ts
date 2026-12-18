import { describe, expect, it } from "vitest";
import { memoryProject } from "../../../test/helpers/memoryProject";
import { FileConflictError, NameProblemError, PALETTES_FOLDER, THEMES_FOLDER, ThemeLibrary } from "../themeLibrary";

const NORD = "# nord\n\n| hex | name |\n|-|-|\n| 2e3440 | nord0 |\n";

describe("the project's palettes and themes", () => {
	it("reads nothing and writes nothing when the folders don't exist", async () => {
		const { project, backend } = await memoryProject({ "_backstage/storyforge/project.md": "---\nformat-version: 1\n---\n" });
		const lib = new ThemeLibrary(project);
		await lib.load();
		expect(lib.palettes).toEqual([]);
		expect(lib.themes).toEqual([]);
		expect(backend.writes).toEqual([]);
	});
	it("loads palettes and themes in natural order, with their texts", async () => {
		const { project } = await memoryProject({
			[`${PALETTES_FOLDER}/b10.md`]: "# b10\n\n| hex | name |\n|-|-|\n| 111111 | a |\n",
			[`${PALETTES_FOLDER}/b2.md`]: "# b2\n\n| hex | name |\n|-|-|\n| 222222 | a |\n",
			[`${THEMES_FOLDER}/nord.md`]: "---\ntheme-format: 1\npalette: nord\n---\n\n# nord\n",
		});
		const lib = new ThemeLibrary(project);
		await lib.load();
		expect(lib.palettes.map((p) => p.palette.name)).toEqual(["b2", "b10"]);
		expect(lib.themes.map((t) => t.name)).toEqual(["nord"]);
		expect(lib.findTheme("themes/nord.md")?.name).toBe("nord");
		expect(lib.findTheme("themes/renamed.md")).toBeUndefined();
		expect(lib.findTheme("nord")?.name).toBe("nord"); // by the theme's H1 when the path no longer finds it
	});
	it("creates, saves by compare-then-write, renames and deletes with a recovery copy first", async () => {
		const { project, backend, trashed } = await memoryProject({});
		const lib = new ThemeLibrary(project);
		const path = await lib.createPalette({ name: "nord", colours: [{ hex: "2e3440", name: "nord0", description: "" }] });
		expect(path).toBe(`${PALETTES_FOLDER}/nord.md`);
		const file = lib.palettes[0];
		await lib.savePalette(file, { name: "nord", colours: [{ hex: "000000", name: "nord0", description: "" }] });
		expect(backend.files.get(path)).toContain("| 000000 | nord0 |");
		// an outside change since the last read: nothing is written
		backend.files.set(path, NORD);
		await expect(lib.savePalette(file, { name: "nord", colours: [] })).rejects.toBeInstanceOf(FileConflictError);
		expect(backend.files.get(path)).toBe(NORD);
		await lib.load();
		const renamed = await lib.renamePalette(lib.palettes[0], "nordic");
		expect(renamed).toBe(`${PALETTES_FOLDER}/nordic.md`);
		expect(backend.files.has(path)).toBe(false);
		await lib.deletePalette(lib.palettes[0]);
		expect(lib.palettes).toEqual([]);
		expect(trashed()).toHaveLength(1);
		expect([...backend.files.keys()].some((k) => k.startsWith("_sf-backup/recovery/_palettes/nordic "))).toBe(true);
	});
	it("refuses a clashing or unusable name, and never overwrites", async () => {
		const { project } = await memoryProject({ [`${PALETTES_FOLDER}/Nord.md`]: NORD });
		const lib = new ThemeLibrary(project);
		await lib.load();
		await expect(lib.createPalette({ name: "nord", colours: [] })).rejects.toBeInstanceOf(NameProblemError);
		await expect(lib.createPalette({ name: "CON", colours: [] })).rejects.toBeInstanceOf(NameProblemError);
		await expect(lib.createPalette({ name: "  ", colours: [] })).rejects.toBeInstanceOf(NameProblemError);
	});
	it("never rewrites a palette that holds more than the maker understands", async () => {
		const text = "# p\n\nSome prose.\n\n| hex | name |\n|-|-|\n| 111111 | a |\n";
		const { project, backend } = await memoryProject({ [`${PALETTES_FOLDER}/p.md`]: text });
		const lib = new ThemeLibrary(project);
		await lib.load();
		expect(lib.palettes[0].extras).toBe(true);
		await expect(lib.savePalette(lib.palettes[0], { name: "p", colours: [] })).rejects.toBeInstanceOf(NameProblemError);
		await expect(lib.renamePalette(lib.palettes[0], "q")).rejects.toBeInstanceOf(NameProblemError);
		expect(backend.files.get(`${PALETTES_FOLDER}/p.md`)).toBe(text);
	});
	it("saves a theme new, then by compare-then-write; a second new theme of the same name is refused", async () => {
		const { project, backend } = await memoryProject({});
		const lib = new ThemeLibrary(project);
		const path = await lib.saveTheme("nord", "---\ntheme-format: 1\npalette: nord\n---\n\n# nord\n", null);
		expect(path).toBe(`${THEMES_FOLDER}/nord.md`);
		await expect(lib.saveTheme("Nord", "# x\n", null)).rejects.toBeInstanceOf(NameProblemError);
		await lib.saveTheme("nord", "# nord changed\n", lib.themes[0]);
		expect(backend.files.get(path)).toBe("# nord changed\n");
		expect(lib.changed()).toBe(false);
	});
});
