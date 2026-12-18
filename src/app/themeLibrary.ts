/**
 * The project's palettes and themes (Brief 26, decisions 196 to 198): Markdown files in `_backstage/storyforge/palettes/` and `.../themes/`. Everything
 * is written through the Project handle (compare-then-write, exclusive create and rename, recovery copy then `.trash/` for a delete). Reading never writes.
 * Opening a project writes nothing: the folders are made when the first file is.
 */
import { BACKSTAGE_ROOT } from "../core/paths";
import { fileNameFor, naturalCompare, readPalette, writePalette, type Palette } from "../core/palette";
import { recoverDeletedFile } from "../core/recovery";
import type { Project } from "../core/project";

export const PALETTES_FOLDER = `${BACKSTAGE_ROOT}/palettes`;
export const THEMES_FOLDER = `${BACKSTAGE_ROOT}/themes`;

export interface PaletteFile {
	path: string;
	palette: Palette;
	skipped: string[];
	/** More than the maker understands: read-only in the maker (decision 198). */
	extras: boolean;
	/** The text as read: the compare-then-write's expectation. */
	text: string;
}
export interface ThemeFile {
	path: string;
	name: string;
	text: string;
}

export class FileConflictError extends Error {
	constructor(public readonly path: string) {
		super(`${path} changed outside storyForge; nothing was written`);
	}
}
export class NameProblemError extends Error {}

const fold = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export class ThemeLibrary {
	palettes: PaletteFile[] = [];
	themes: ThemeFile[] = [];
	private stamp = "";

	constructor(private readonly project: Project) {}

	/** A cheap fingerprint of the two folders (names, sizes, times), to notice an outside change without reading. */
	fingerprint(): string {
		const part = (folder: string): string =>
			this.project.isFolder(folder) ? this.project.list(folder).filter((e) => e.kind === "file" && e.extension === "md").map((e) => `${e.path}|${e.size}|${e.mtimeMs}`).sort().join(";") : "";
		return `${part(PALETTES_FOLDER)}#${part(THEMES_FOLDER)}`;
	}
	changed(): boolean {
		return this.fingerprint() !== this.stamp;
	}

	async load(): Promise<void> {
		this.stamp = this.fingerprint();
		const files = (folder: string) => (this.project.isFolder(folder) ? this.project.list(folder).filter((e) => e.kind === "file" && e.extension === "md") : []);
		const palettes: PaletteFile[] = [];
		for (const e of files(PALETTES_FOLDER)) {
			try {
				const text = await this.project.readText(e.path);
				const r = readPalette(text, e.basename);
				palettes.push({ path: e.path, palette: r.palette, skipped: r.skipped, extras: r.extras, text });
			} catch {
				/* unreadable now: left out until the next load */
			}
		}
		const themes: ThemeFile[] = [];
		for (const e of files(THEMES_FOLDER)) {
			try {
				const text = await this.project.readText(e.path);
				const h1 = /^#\s+(.+?)\s*$/m.exec(text.replace(/^---\n[\s\S]*?\n---\n/, ""))?.[1];
				themes.push({ path: e.path, name: h1 ?? e.basename, text });
			} catch {
				/* as above */
			}
		}
		this.palettes = palettes.sort((a, b) => naturalCompare(a.palette.name, b.palette.name));
		this.themes = themes.sort((a, b) => naturalCompare(a.name, b.name));
	}

	paletteNamed(name: string): PaletteFile | undefined {
		return this.palettes.find((p) => fold(p.palette.name) === fold(name));
	}
	themeNamed(name: string): ThemeFile | undefined {
		return this.themes.find((t) => fold(t.name) === fold(name));
	}
	/** A theme by the path `project.md` holds, else by its H1 (the 5 November sketch); undefined when neither finds it. */
	findTheme(stored: string): ThemeFile | undefined {
		return this.themes.find((t) => t.path === `${BACKSTAGE_ROOT}/${stored}` || t.path === stored) ?? this.themeNamed(stored.replace(/^themes\//, "").replace(/\.md$/i, ""));
	}

	private clash(folder: string, file: string, except?: string): boolean {
		return this.project.list(folder).some((e) => e.path !== except && fold(e.name) === fold(file));
	}
	private nameToPath(folder: string, name: string, except?: string): string {
		const f = fileNameFor(name);
		if ("problem" in f) throw new NameProblemError(`"${name}": ${f.problem}`);
		if (this.clash(folder, f.file, except)) throw new NameProblemError(`"${name}" is already used by another file here`);
		return `${folder}/${f.file}`;
	}

	// ---- palettes
	async createPalette(palette: Palette): Promise<string> {
		const path = this.nameToPath(PALETTES_FOLDER, palette.name);
		await this.project.createFolder(PALETTES_FOLDER);
		await this.project.createFile(path, writePalette(palette));
		await this.load();
		return path;
	}
	/** Compare-then-write against the text the maker last saw. */
	async savePalette(file: PaletteFile, palette: Palette): Promise<void> {
		if (file.extras) throw new NameProblemError("this palette holds more than storyForge understands; duplicate it to edit a clean copy");
		await this.writeIfUnchanged(file.path, file.text, writePalette(palette));
		await this.load();
	}
	async renamePalette(file: PaletteFile, name: string): Promise<string> {
		if (file.extras) throw new NameProblemError("this palette holds more than storyForge understands; duplicate it to edit a clean copy");
		const to = this.nameToPath(PALETTES_FOLDER, name, file.path);
		if (to !== file.path) await this.project.rename(file.path, to);
		await this.writeIfUnchanged(to, file.text, writePalette({ ...file.palette, name: name.trim() }));
		await this.load();
		return to;
	}
	async deletePalette(file: PaletteFile): Promise<void> {
		await this.removeWithCopy("palette", file.path, file.palette.name);
	}

	// ---- themes
	async saveTheme(name: string, text: string, expected: ThemeFile | null): Promise<string> {
		if (expected) {
			await this.writeIfUnchanged(expected.path, expected.text, text);
			await this.load();
			return expected.path;
		}
		const path = this.nameToPath(THEMES_FOLDER, name);
		await this.project.createFolder(THEMES_FOLDER);
		await this.project.createFile(path, text);
		await this.load();
		return path;
	}
	async deleteTheme(file: ThemeFile): Promise<void> {
		await this.removeWithCopy("theme", file.path, file.name);
	}

	private async writeIfUnchanged(path: string, expected: string, next: string): Promise<void> {
		let conflict = false;
		await this.project.updateText(path, (current) => {
			if (current !== expected) {
				conflict = true;
				return null;
			}
			return next;
		});
		if (conflict) throw new FileConflictError(path);
	}
	private async removeWithCopy(kind: "palette" | "theme", path: string, name: string): Promise<void> {
		const text = await this.project.readText(path);
		const copy = await recoverDeletedFile(this.project, kind, name, text);
		if (!copy.ok) throw copy.error;
		await this.project.retire(path);
		await this.load();
	}
}
