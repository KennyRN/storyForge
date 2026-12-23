import type { ProjectSettings } from "../../app/settings";
import { FONT_FAMILIES } from "../../core/fontFamilies";
import { TYPE_STYLES } from "../../core/typeStyles";

const NAMES: Partial<Record<keyof ProjectSettings, string>> = {
	storyKind: "This story is",
	codexColour: "Codex colour",
	dataColour: "Data colour",
	chapterBarColour: "Chapter length bar colour",
	typewriterScrolling: "Typewriter scrolling",
	typewriterLine: "Caret line",
	selectionColour: "Selection colour",
	boldColour: "Bold colour",
	italicColour: "Italic colour",
	boldItalicColour: "Bold italic colour",
	smallHeadingColour: "small heading colour",
	libraryHeaderColour: "library header colour",
	placedColour: "placed colour",
	unplacedColour: "unplaced colour",
	dataLabelColour: "data label colour",
	dataValueColour: "data colour (value)",
	railColour: "rail colour",
	hideSeriesPane: "Hide the series pane",
	autoFocus: "Opens in",
	layout: "Layout",
	automaticBackup: "Automatic backups",
	automaticBackupFrequency: "Backup frequency",
	seriesNumberingStyle: "Series numbering",
	chapterNumberingStyle: "Chapter numbering",
	sessionIdleMinutes: "Idle limit (minutes)",
	sessionMinShownMinutes: "Shortest session listed (minutes)",
	sessionEditingWpm: "Editing pace (words a minute)",
	showSessionReadout: "Live session readout",
	typingSmartPunctuation: "Smart punctuation",
	typingNameAutocorrect: "Name autocorrect",
	typingShortcodes: "Shortcodes",
	typingShortcodeNames: "Names in the shortcode popup",
	typingSpecialCharactersButton: "Special-characters button",
	typingElisions: "Elisions",
	typingNameOptOuts: "Names not corrected",
	typingWordList: "Word list",
	typingShortcodeList: "Shortcodes",
	typingSpecialCharacters: "Special characters",
};
const PARTS: Record<string, string> = { Codex: "Codex list", Novel: "Novel title", Series: "Series name", Chapter: "Selected chapter" };

/** The name the settings view gives a setting. */
export function settingName(key: string): string {
	const known = NAMES[key as keyof ProjectSettings];
	if (known) return known;
	const m = /^appearance(Codex|Novel|Series|Chapter)(Font|Weight|Size)$/.exec(key);
	if (m) return `${PARTS[m[1]]}: ${m[2].toLowerCase()}`;
	if (key === "typeInterfaceFont") return "Interface font";
	if (key === "typeWritingFont") return "Writing font";
	const t = /^type([A-Z][A-Za-z]*?)(Font|Weight|Size)$/.exec(key);
	const style = t && TYPE_STYLES.find((s) => s.id.toLowerCase() === t[1].toLowerCase());
	return t && style ? `${style.name}: ${t[2].toLowerCase()}` : key;
}

/** A value as a person reads it. */
export function settingValue(value: unknown): string {
	if (value === true) return "On";
	if (value === false) return "Off";
	if (value === null || value === undefined) return "Off";
	if (Array.isArray(value)) return `${value.length} ${value.length === 1 ? "entry" : "entries"}`;
	if (typeof value === "object") return `${Object.keys(value).length} entries`;
	return String(value);
}

/** Proper names and abbreviations Settings keeps as written (Tweaks 3 §1.2): font families, Everforest, Tabler, PoV. */
const KEPT_NAMES = [...FONT_FAMILIES, "Everforest", "Tabler", "PoV"].sort((a, b) => b.length - a.length);

/**
 * A Settings label, in lowercase (Tweaks 3 §1.2): every row label and group heading, and the screen-reader name that follows it. Proper names (font families,
 * Everforest, Tabler) and abbreviations such as PoV keep their case.
 */
export function settingLabel(text: string): string {
	const kept: string[] = [];
	let marked = text;
	for (const name of KEPT_NAMES) marked = marked.split(name).join(`\u0000${kept.push(name) - 1}\u0000`);
	return marked.toLowerCase().replace(/\u0000(\d+)\u0000/g, (_, i: string) => kept[Number(i)]);
}
