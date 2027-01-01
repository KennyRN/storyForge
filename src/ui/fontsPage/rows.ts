import { APPEARANCE_BASE_PX, DEFAULT_PROJECT_SETTINGS, FORMATTING_KEYS, appearanceKey, typeKey, type AppearancePart, type FormattingKey, type ProjectSettings } from "../../app/settings";
import { nearestWeight, type FontFamily } from "../../core/fontFamilies";
import { BASE_DEFAULTS, resolvedFont, styleOf, type StyleFont, type TypeStyleId } from "../../core/typeStyles";

/**
 * What the Fonts page offers (Kenny, 1 January 2027): the font, weight and size of what the storytelling side draws, each set on its own. A row is
 * a type style (size in pixels) or one of the left sidebar's four parts (size in rem, stored that way and drawn against `APPEARANCE_BASE_PX`),
 * or the font of everything else in that sidebar, which keeps its own weights and sizes.
 */
export type TypeRow =
	| { kind: "sidebar"; label: string }
	| { kind: "style"; id: TypeStyleId; label: string; weightOnly?: boolean }
	| { kind: "part"; id: AppearancePart; label: string };

export const ROW_GROUPS: readonly { title: string; rows: readonly TypeRow[] }[] = [
	{ title: "Chapter", rows: [{ kind: "style", id: "prose", label: "Prose" }] },
	{
		title: "Left Sidebar",
		rows: [
			{ kind: "part", id: "series", label: "Series Name" },
			{ kind: "part", id: "novel", label: "Novel Title" },
			{ kind: "part", id: "chapter", label: "Selected Chapter" },
			{ kind: "part", id: "codex", label: "Codex List" },
			{ kind: "sidebar", label: "Stats and Other Text" },
		],
	},
	{
		title: "Interface Text",
		rows: [
			{ kind: "style", id: "body", label: "Body" },
			{ kind: "style", id: "bodyBold", label: "Body Bold", weightOnly: true },
			{ kind: "style", id: "smallHeading", label: "Small Heading" },
			{ kind: "style", id: "hint", label: "Hint" },
		],
	},
];
export const TYPE_ROWS: readonly TypeRow[] = ROW_GROUPS.flatMap((g) => g.rows);

/** The chapter's formatting, each with the colour the author can give it. */
export const COLOUR_ROWS: readonly { key: FormattingKey; label: string }[] = [
	{ key: "boldColour", label: "Bold" },
	{ key: "italicColour", label: "Italic" },
	{ key: "boldItalicColour", label: "Bold Italic" },
	{ key: "linkColour", label: "Links" },
	{ key: "quoteColour", label: "Block Quote Background" },
	{ key: "quoteEdgeColour", label: "Block Quote Edge" },
	{ key: "codeColour", label: "Code Background" },
	{ key: "tableHeadingColour", label: "Table Headings" },
];

/** The settings keys a row can change. */
export function rowKeys(row: TypeRow): (keyof ProjectSettings)[] {
	if (row.kind === "sidebar") return ["typeSidebarFont"];
	if (row.kind === "part") return [appearanceKey(row.id, "Font"), appearanceKey(row.id, "Weight"), appearanceKey(row.id, "Size")];
	if (row.weightOnly) return [typeKey(row.id, "Weight")];
	return [typeKey(row.id, "Font"), typeKey(row.id, "Weight"), typeKey(row.id, "Size")];
}

/** Everything the page can change. Nothing else is ever written by it, except by Reset. */
export const PAGE_KEYS: readonly (keyof ProjectSettings)[] = [...TYPE_ROWS.flatMap(rowKeys), ...FORMATTING_KEYS];
/** Everything Reset puts back: the page's own, and the fonts an earlier version let the author change that no page lists now (the library side's text styles, and the interface and writing fonts they follow). */
export const RESET_KEYS: readonly (keyof ProjectSettings)[] = (Object.keys(DEFAULT_PROJECT_SETTINGS) as (keyof ProjectSettings)[]).filter((k) => /^(type[A-Z].*|appearance[A-Z].*)(Font|Weight|Size)$/.test(k) || (FORMATTING_KEYS as readonly string[]).includes(k));

/** What a row draws as: its resolved family, and the weight that family really has. */
export function resolveRow(settings: ProjectSettings, row: TypeRow): { family: FontFamily; weight: number; sizePx: number } {
	if (row.kind === "sidebar") return { family: settings.typeSidebarFont, weight: 400, sizePx: 0 };
	if (row.kind === "part") {
		const family = resolvedFont(settings[appearanceKey(row.id, "Font")] as StyleFont, BASE_DEFAULTS.sidebar);
		return { family, weight: nearestWeight(family, settings[appearanceKey(row.id, "Weight")] as number), sizePx: +((settings[appearanceKey(row.id, "Size")] as number) * APPEARANCE_BASE_PX).toFixed(2) };
	}
	const from = row.weightOnly ? "body" : row.id; // Body Bold takes Body's font and size
	const family = resolvedFont(settings[typeKey(from, "Font")] as StyleFont, styleOf(row.id).base === "writing" ? settings.typeWritingFont : settings.typeInterfaceFont);
	return { family, weight: nearestWeight(family, settings[typeKey(row.id, "Weight")] as number), sizePx: settings[typeKey(from, "Size")] as number };
}

/** The keys whose value on the page differs from the project's. Only these are written. */
export const changedKeys = (page: ProjectSettings, stored: ProjectSettings): (keyof ProjectSettings)[] => RESET_KEYS.filter((k) => page[k] !== stored[k]);
