import { DEFAULT_PROJECT_SETTINGS } from "../../app/settings";
import { APPEARANCE_BASE_PX, APPEARANCE_PARTS, APPEARANCE_SIZE_RANGE, APPEARANCE_SIZE_STEP, appearanceKey, typeKey, type AppearancePart, type ProjectSettings } from "../../app/settings";
import { FAMILY_INFO, nearestWeight, type FontFamily } from "../../core/fontFamilies";
import { FOLLOW, TYPE_STYLES, resolvedFont, styleOf, type StyleFont, type TypeStyleId } from "../../core/typeStyles";
import { SIDES } from "../sides";
import { REGIONS, type Region, type SpecimenView } from "./regions";

/**
 * The fonts and sizes the theme mode offers (Brief 25 §3.2, Brief 27 §6): the two base fonts and the styles its two sides draw; each side lists its
 * own (`on`; neither named means both). Display is left out: nothing here draws it. A row is a base font, a type style (size in pixels) or one of the navigator's four parts
 * (size in rem, stored that way and drawn against `APPEARANCE_BASE_PX`).
 */
export type TypeRow =
	| { kind: "base"; id: "interface" | "writing"; label: string; copyName: string; on?: undefined; since?: undefined }
	| { kind: "style"; id: TypeStyleId; label: string; copyName: string; group: "interface" | "writing"; weightOnly?: boolean; fontOnly?: boolean; on?: RowSide; since?: true }
	| { kind: "part"; id: AppearancePart; label: string; copyName: string; on?: RowSide; since?: undefined };
/** Which sections list a row: the writing sides (storytelling and editing, which share their left panel) or the library side. */
type RowSide = "storytelling" | "storyforge";

export const TYPE_ROWS: readonly TypeRow[] = [
	{ kind: "base", id: "interface", label: "interface font", copyName: "Interface font" },
	{ kind: "base", id: "writing", label: "writing font", copyName: "Writing font" },
	{ kind: "style", id: "body", label: "body", copyName: "Body", group: "interface" },
	{ kind: "style", id: "bodyBold", label: "body bold", copyName: "Body bold", group: "interface", weightOnly: true },
	{ kind: "style", id: "smallHeading", label: "small heading", copyName: "Small heading", group: "interface" },
	{ kind: "style", id: "hint", label: "hint", copyName: "Hint", group: "interface" },
	{ kind: "part", id: "series", label: "series name", copyName: "Series name", on: "storytelling" },
	{ kind: "part", id: "novel", label: "novel title", copyName: "Novel title", on: "storytelling" },
	{ kind: "part", id: "chapter", label: "selected chapter", copyName: "Selected chapter", on: "storytelling" },
	{ kind: "part", id: "codex", label: "codex list", copyName: "Codex list" },
	{ kind: "style", id: "prose", label: "prose", copyName: "Prose", group: "writing" },
	{ kind: "style", id: "title", label: "title", copyName: "Title", group: "interface", on: "storyforge", since: true },
	{ kind: "style", id: "libraryHeader", label: "library header", copyName: "Library header", group: "interface", on: "storyforge", since: true },
	{ kind: "style", id: "placed", label: "placed", copyName: "Placed", group: "interface", on: "storyforge", since: true },
	{ kind: "style", id: "unplaced", label: "unplaced", copyName: "Unplaced", group: "interface", on: "storyforge", since: true },
	{ kind: "style", id: "dataLabel", label: "data label", copyName: "Data label", group: "interface", on: "storyforge", since: true },
	{ kind: "style", id: "data", label: "data", copyName: "Data", group: "interface", on: "storyforge", since: true },
	{ kind: "style", id: "barName", label: "data bar", copyName: "Data bar", group: "interface", fontOnly: true, on: "storyforge", since: true },
	{ kind: "style", id: "fields", label: "context and library fields", copyName: "Context and library fields", group: "writing", on: "storyforge", since: true },
	{ kind: "style", id: "reading", label: "read-only context fields", copyName: "Read-only context fields", group: "writing", on: "storyforge", since: true },
];

/** Whether a section lists a row: only what that side draws. */
export const rowListedOn = (row: TypeRow, side: SpecimenView["side"]): boolean => !row.on || row.on === SIDES[side].left;

/** The settings keys a row can change. */
export function rowKeys(row: TypeRow): (keyof ProjectSettings)[] {
	if (row.kind === "base") return [row.id === "interface" ? "typeInterfaceFont" : "typeWritingFont"];
	if (row.kind === "part") return [appearanceKey(row.id, "Font"), appearanceKey(row.id, "Weight"), appearanceKey(row.id, "Size")];
	if (row.weightOnly) return [typeKey(row.id, "Weight")];
	if (row.fontOnly) return [typeKey(row.id, "Font")];
	return [typeKey(row.id, "Font"), typeKey(row.id, "Weight"), typeKey(row.id, "Size")];
}

export const ALL_KEYS: readonly (keyof ProjectSettings)[] = TYPE_ROWS.flatMap(rowKeys);
/** The keys a theme of 1.14.0 or earlier holds: the rest stay as the project's settings have them until it is next saved. */
export const KEYS_1_14: readonly (keyof ProjectSettings)[] = TYPE_ROWS.filter((r) => !r.since).flatMap(rowKeys);

/** What a row draws as: its resolved family, the weight that family really has, and the size in pixels. */
export function resolveRow(settings: ProjectSettings, row: TypeRow): { family: FontFamily; weight: number; sizePx: number } {
	if (row.kind === "base") {
		const family = settings[row.id === "interface" ? "typeInterfaceFont" : "typeWritingFont"] as FontFamily;
		return { family, weight: 400, sizePx: 0 };
	}
	if (row.kind === "part") {
		const family = resolvedFont(settings[appearanceKey(row.id, "Font")] as StyleFont, settings.typeInterfaceFont);
		return { family, weight: nearestWeight(family, settings[appearanceKey(row.id, "Weight")] as number), sizePx: +((settings[appearanceKey(row.id, "Size")] as number) * APPEARANCE_BASE_PX).toFixed(2) };
	}
	const style = styleOf(row.id);
	const from = row.weightOnly ? "body" : row.id; // Body bold takes Body's font and size
	const base = style.base === "interface" ? settings.typeInterfaceFont : settings.typeWritingFont;
	const family = resolvedFont(settings[typeKey(from as TypeStyleId, "Font")] as StyleFont, base);
	if (row.fontOnly) return { family, weight: nearestWeight(family, style.weight), sizePx: style.size }; // the bar name's weight and size are fixed
	return { family, weight: nearestWeight(family, settings[typeKey(row.id, "Weight")] as number), sizePx: settings[typeKey(from as TypeStyleId, "Size")] as number };
}

/** The keys that differ between the sandbox's settings and the project's stored ones, among the theme mode's own. Only these are ever written. */
export function changedKeys(sandbox: ProjectSettings, stored: ProjectSettings): (keyof ProjectSettings)[] {
	return ALL_KEYS.filter((k) => JSON.stringify(sandbox[k]) !== JSON.stringify(stored[k]));
}

export { APPEARANCE_PARTS, APPEARANCE_SIZE_RANGE, APPEARANCE_SIZE_STEP, FAMILY_INFO, FOLLOW, TYPE_STYLES };

/** What a theme file adds to Copy's text (Brief 26): the palette it links to, and which regions are linked to which palette colour. */
export interface ThemeFileExtras {
	palette: string;
	links?: Readonly<Record<string, string | undefined>>;
}

/** The theme as Markdown (§3.6; decisions 196 to 198): with `extras` it is the theme *file*, frontmatter included, and Copy gives exactly that text. Bare hex without `#`, so Obsidian doesn't read them as tags; linked colours as `hex (name)`; sizes in pixels; LF line endings, ending with a newline. */
export function copyThemeText(name: string, colours: Readonly<Record<string, string>>, settings: ProjectSettings, regions: readonly Region[] = REGIONS, extras?: ThemeFileExtras): string {
	const out: string[] = extras ? ["---", "theme-format: 1", `palette: ${extras.palette}`, "---", ""] : [];
	out.push(`# ${name.trim() || "Theme"}`, "", "## Colours", "");
	for (const region of regions) {
		const link = extras?.links?.[region.id];
		out.push(`### ${region.id}`, link ? `${colours[region.id] ?? ""} (${link})` : (colours[region.id] ?? ""), "");
	}
	out.push("## Type", "");
	for (const row of TYPE_ROWS) {
		const look = resolveRow(settings, row);
		out.push(`### ${row.copyName}`);
		if (row.kind === "base") out.push(look.family);
		else out.push(`${look.family}, ${look.weight}, ${look.sizePx} px${FAMILY_INFO[look.family].softWonk ? ", softness 0" : ""}`);
		out.push("");
	}
	return out.join("\n").replace(/\n+$/, "\n");
}

export interface ParsedTheme {
	name: string;
	/** The palette the theme names (frontmatter), or "" when it names none. */
	palette: string;
	format: number;
	/** Each region the file holds, with its link if any. A region the file lacks isn't here (the project's settings draw it). */
	colours: Record<string, { hex: string; link?: string }>;
	/** The type values the file held, as the settings keys they set. A style it lacks isn't here. */
	settings: Partial<Record<keyof ProjectSettings, unknown>>;
	/** Regions whose value wasn't a usable hex. */
	badColours: string[];
}

/** Reads a theme file. Forgiving: unknown sections and lines are ignored; nothing is ever rewritten because it was read. */
export function parseThemeText(text: string, fallbackName: string, base: ProjectSettings): ParsedTheme {
	let body = text.replace(/\r\n?/g, "\n");
	let palette = "";
	let format = 1;
	const fm = /^---\n([\s\S]*?)\n---\n?/.exec(body);
	if (fm) {
		body = body.slice(fm[0].length);
		for (const line of fm[1].split("\n")) {
			const m = /^([A-Za-z-]+):\s*(.*?)\s*$/.exec(line);
			if (!m) continue;
			if (m[1] === "palette") palette = m[2].replace(/^["']|["']$/g, "");
			if (m[1] === "theme-format" && Number.isFinite(Number(m[2]))) format = Number(m[2]);
		}
	}
	const lines = body.split("\n");
	const name = lines.map((l) => /^#\s+(.+?)\s*$/.exec(l)?.[1]).find(Boolean) ?? fallbackName;
	const sections: Record<string, string> = {};
	let section = "";
	let key: string | null = null;
	for (const l of lines) {
		const h2 = /^##\s+(.+?)\s*$/.exec(l);
		const h3 = /^###\s+(.+?)\s*$/.exec(l);
		if (h3) { key = h3[1]; continue; }
		if (h2) { section = h2[1].toLowerCase(); key = null; continue; }
		if (key && l.trim() && !(section + "/" + key in sections)) sections[section + "/" + key] = l.trim();
	}
	const colours: ParsedTheme["colours"] = {};
	const badColours: string[] = [];
	for (const region of REGIONS) {
		const raw = sections["colours/" + region.id];
		if (raw === undefined) continue;
		const m = /^#?([0-9a-fA-F]{6})(?:\s*\((.+)\))?$/.exec(raw);
		if (!m) { badColours.push(region.id); continue; }
		colours[region.id] = { hex: m[1].toLowerCase(), ...(m[2]?.trim() ? { link: m[2].trim() } : {}) };
	}
	const settings: ParsedTheme["settings"] = {};
	const families = Object.keys(FAMILY_INFO) as FontFamily[];
	const family = (s: string): FontFamily | null => families.find((f) => f.toLowerCase() === s.trim().toLowerCase()) ?? null;
	const baseFont = (id: "interface" | "writing"): FontFamily => {
		const raw = sections["type/" + (id === "interface" ? "Interface font" : "Writing font")];
		return (raw && family(raw)) || (base[id === "interface" ? "typeInterfaceFont" : "typeWritingFont"] as FontFamily);
	};
	const bases = { interface: baseFont("interface"), writing: baseFont("writing") };
	for (const row of TYPE_ROWS) {
		const raw = sections["type/" + row.copyName];
		if (raw === undefined) continue;
		if (row.kind === "base") {
			const f = family(raw);
			if (f) settings[rowKeys(row)[0]] = f;
			continue;
		}
		const m = /^(.+?),\s*(\d+),\s*([\d.]+)\s*px/.exec(raw);
		const f = m && family(m[1]);
		if (!m || !f) continue;
		const keys = rowKeys(row);
		if (row.kind === "part") {
			const baseFam = bases.interface;
			settings[keys[0]] = f === baseFam && DEFAULT_PROJECT_SETTINGS[keys[0]] === FOLLOW ? FOLLOW : f;
			settings[keys[1]] = Number(m[2]);
			settings[keys[2]] = +(Number(m[3]) / APPEARANCE_BASE_PX).toFixed(4);
		} else if (row.weightOnly) {
			settings[keys[0]] = Number(m[2]);
		} else {
			const baseFam = bases[row.group];
			settings[keys[0]] = f === baseFam && DEFAULT_PROJECT_SETTINGS[keys[0]] === FOLLOW ? FOLLOW : f; // the file names the resolved family: it reads as "follow" only where follow is that style's default
			if (row.fontOnly) continue;
			settings[keys[1]] = Number(m[2]);
			settings[keys[2]] = Number(m[3]);
		}
	}
	return { name, palette, format, colours, settings, badColours };
}
