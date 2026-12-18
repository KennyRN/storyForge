import { APPEARANCE_BASE_PX, APPEARANCE_PARTS, APPEARANCE_SIZE_RANGE, APPEARANCE_SIZE_STEP, appearanceKey, typeKey, type AppearancePart, type ProjectSettings } from "../../app/settings";
import { FAMILY_INFO, nearestWeight, type FontFamily } from "../../core/fontFamilies";
import { FOLLOW, TYPE_STYLES, resolvedFont, styleOf, type StyleFont, type TypeStyleId } from "../../core/typeStyles";
import { REGIONS, type Region } from "./regions";

/**
 * The fonts and sizes the theme mode offers (Brief 25 §3.2): the two base fonts and the styles the specimen draws. Library mode's styles and
 * any style the specimen doesn't draw are left out. A row is a base font, a type style (size in pixels) or one of the navigator's four parts
 * (size in rem, stored that way and drawn against `APPEARANCE_BASE_PX`).
 */
export type TypeRow =
	| { kind: "base"; id: "interface" | "writing"; label: string; copyName: string }
	| { kind: "style"; id: TypeStyleId; label: string; copyName: string; group: "interface" | "writing"; weightOnly?: boolean }
	| { kind: "part"; id: AppearancePart; label: string; copyName: string };

export const TYPE_ROWS: readonly TypeRow[] = [
	{ kind: "base", id: "interface", label: "interface font", copyName: "Interface font" },
	{ kind: "base", id: "writing", label: "writing font", copyName: "Writing font" },
	{ kind: "style", id: "body", label: "body", copyName: "Body", group: "interface" },
	{ kind: "style", id: "bodyBold", label: "body bold", copyName: "Body bold", group: "interface", weightOnly: true },
	{ kind: "style", id: "smallHeading", label: "small heading", copyName: "Small heading", group: "interface" },
	{ kind: "style", id: "hint", label: "hint", copyName: "Hint", group: "interface" },
	{ kind: "part", id: "series", label: "series name", copyName: "Series name" },
	{ kind: "part", id: "novel", label: "novel title", copyName: "Novel title" },
	{ kind: "part", id: "chapter", label: "selected chapter", copyName: "Selected chapter" },
	{ kind: "part", id: "codex", label: "codex list", copyName: "Codex list" },
	{ kind: "style", id: "prose", label: "prose", copyName: "Prose", group: "writing" },
];

/** The settings keys a row can change. */
export function rowKeys(row: TypeRow): (keyof ProjectSettings)[] {
	if (row.kind === "base") return [row.id === "interface" ? "typeInterfaceFont" : "typeWritingFont"];
	if (row.kind === "part") return [appearanceKey(row.id, "Font"), appearanceKey(row.id, "Weight"), appearanceKey(row.id, "Size")];
	if (row.weightOnly) return [typeKey(row.id, "Weight")];
	return [typeKey(row.id, "Font"), typeKey(row.id, "Weight"), typeKey(row.id, "Size")];
}

export const ALL_KEYS: readonly (keyof ProjectSettings)[] = TYPE_ROWS.flatMap(rowKeys);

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
	return { family, weight: nearestWeight(family, settings[typeKey(row.id, "Weight")] as number), sizePx: settings[typeKey(from as TypeStyleId, "Size")] as number };
}

/** The keys that differ between the sandbox's settings and the project's stored ones, among the theme mode's own. Only these are ever written. */
export function changedKeys(sandbox: ProjectSettings, stored: ProjectSettings): (keyof ProjectSettings)[] {
	return ALL_KEYS.filter((k) => JSON.stringify(sandbox[k]) !== JSON.stringify(stored[k]));
}

export { APPEARANCE_PARTS, APPEARANCE_SIZE_RANGE, APPEARANCE_SIZE_STEP, FAMILY_INFO, FOLLOW, TYPE_STYLES };

/** The theme as Markdown (§3.6): the first draft of the Forge Family theme format. Bare hex without `#`, so Obsidian doesn't read them as tags; sizes in pixels; LF line endings, ending with a newline. */
export function copyThemeText(name: string, colours: Readonly<Record<string, string>>, settings: ProjectSettings, regions: readonly Region[] = REGIONS): string {
	const out: string[] = [`# ${name.trim() || "Theme"}`, "", "## Colours", ""];
	for (const region of regions) out.push(`### ${region.id}`, colours[region.id] ?? "", "");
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
