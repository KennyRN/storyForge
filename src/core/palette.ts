/**
 * Palettes (Brief 26, decisions 196 to 198): a palette is a Markdown file, an H1 (its name) and a table of hex, name and description. Read by column
 * heading (any case, any order; description optional), bad rows skipped and listed, never rewritten because of them. Written in one fixed form: lower-case
 * hex without `#`, natural name order. Pure: no disk, no DOM.
 */
import { windowsNameProblem } from "./windowsNames";

export interface PaletteColour {
	/** Six lower-case hex digits, no `#`. */
	hex: string;
	name: string;
	description: string;
}

export interface Palette {
	name: string;
	colours: PaletteColour[];
}

export interface PaletteReading {
	palette: Palette;
	/** Rows left out, each with the reason (shown in one notice; the file is never rewritten for them). */
	skipped: string[];
	/** True when the file holds more than the maker writes (other columns, text or tables outside the one table, a second heading): it opens read-only in the maker (decision 198). */
	extras: boolean;
}

/** `nord2` before `nord10`; case and accents ignored. */
export function naturalCompare(a: string, b: string): number {
	return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

const HEX = /^#?([0-9a-fA-F]{6})$/;
export const parseHexDigits = (text: string): string | null => {
	const m = HEX.exec(text.trim());
	return m ? m[1].toLowerCase() : null;
};

const cells = (line: string): string[] => {
	let t = line.trim();
	if (t.startsWith("|")) t = t.slice(1);
	if (t.endsWith("|")) t = t.slice(0, -1);
	return t.split("|").map((c) => c.trim());
};
const isTableLine = (line: string): boolean => line.trim().startsWith("|");
const isSeparator = (line: string): boolean => isTableLine(line) && cells(line).every((c) => /^:?-{1,}:?$/.test(c));

/** Reads a palette. `fallbackName` is used when the file has no H1. */
export function readPalette(text: string, fallbackName: string): PaletteReading {
	const lines = text.replace(/\r\n?/g, "\n").split("\n");
	let name = "";
	let h1 = -1;
	for (let i = 0; i < lines.length; i++) {
		const m = /^#\s+(.+?)\s*#*\s*$/.exec(lines[i]);
		if (m) {
			name = m[1].trim();
			h1 = i;
			break;
		}
	}
	const skipped: string[] = [];
	const colours: PaletteColour[] = [];
	let extras = false;
	// The first table after the H1 (or in the file).
	let start = -1;
	for (let i = h1 + 1; i < lines.length; i++) if (isTableLine(lines[i]) && i + 1 < lines.length && isSeparator(lines[i + 1])) { start = i; break; }
	let end = start;
	if (start >= 0) {
		const head = cells(lines[start]).map((c) => c.toLowerCase());
		const col = (names: string[]): number => head.findIndex((h) => names.includes(h));
		const iHex = col(["hex code", "hex", "hex colour", "hex color", "colour", "color"]);
		const iName = col(["name"]);
		const iDesc = col(["description"]);
		const known = new Set([iHex, iName, iDesc].filter((i) => i >= 0));
		if (head.some((_, i) => !known.has(i))) extras = true;
		const seen = new Set<string>();
		for (end = start + 2; end < lines.length && isTableLine(lines[end]); end++) {
			const c = cells(lines[end]);
			const label = `row ${end - start - 1}`;
			const hex = iHex >= 0 ? parseHexDigits(c[iHex] ?? "") : null;
			const nm = iName >= 0 ? (c[iName] ?? "").trim() : "";
			if (!hex) { skipped.push(`${label}: not a six-digit hex`); continue; }
			if (!nm) { skipped.push(`${label}: no name`); continue; }
			const key = nm.toLowerCase();
			if (seen.has(key)) { skipped.push(`${label}: the name "${nm}" is used twice`); continue; }
			seen.add(key);
			colours.push({ hex, name: nm, description: iDesc >= 0 ? (c[iDesc] ?? "").trim() : "" });
		}
		if (iHex < 0 || iName < 0) { extras = true; skipped.push("the table needs a hex column and a name column"); }
	}
	// Anything outside the table and the heading that isn't blank: more than the maker understands.
	lines.forEach((l, i) => {
		if (!l.trim() || i === h1) return;
		if (start >= 0 && i >= start && i < end) return;
		extras = true;
	});
	if (start < 0 && lines.some((l) => l.trim() && !/^#\s+/.test(l))) extras = true;
	colours.sort((a, b) => naturalCompare(a.name, b.name));
	return { palette: { name: name || fallbackName, colours }, skipped, extras };
}

/** The one form the app writes. */
export function writePalette(p: Palette): string {
	const rows = [...p.colours].sort((a, b) => naturalCompare(a.name, b.name));
	const out = [`# ${p.name}`, "", "| hex code | name | description |", "|---|---|---|"];
	for (const c of rows) out.push(`| ${c.hex} | ${c.name} | ${c.description.replace(/\|/g, "/")} |`);
	return out.join("\n") + "\n";
}

/** Problems that stop a palette being saved, one line each, naming the row. */
export function paletteProblems(rows: ReadonlyArray<{ hex: string; name: string }>): string[] {
	const out: string[] = [];
	const seen = new Map<string, number>();
	rows.forEach((r, i) => {
		if (!parseHexDigits(r.hex)) out.push(`row ${i + 1}: "${r.hex}" is not a six-digit hex`);
		if (!r.name.trim()) out.push(`row ${i + 1}: it has no name`);
		else if (/[|\n]/.test(r.name)) out.push(`row ${i + 1}: a name can't hold | or a line break`);
		else {
			const k = r.name.trim().toLowerCase();
			if (seen.has(k)) out.push(`row ${i + 1}: the name "${r.name.trim()}" is also row ${(seen.get(k) ?? 0) + 1}`);
			else seen.set(k, i);
		}
	});
	return out;
}

/** The file name a palette or theme name makes (once, at creation or rename): a name's unsafe characters become `-`. A null return is a name that can't be a file. */
export function fileNameFor(name: string): { file: string } | { problem: string } {
	const trimmed = name.trim();
	if (!trimmed) return { problem: "it needs a name" };
	let base = trimmed.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/[. ]+$/g, "");
	if (!base) return { problem: "its name has nothing a file name can hold" };
	const bad = windowsNameProblem(base);
	if (bad) return { problem: bad };
	return { file: `${base}.md` };
}

// ---- linked colours: `2e3440 (nord0)`

export interface LinkedColour {
	hex: string;
	/** The palette colour's name, or undefined when the colour isn't linked. */
	link?: string;
}
export function formatLinked(c: LinkedColour): string {
	return c.link ? `${c.hex} (${c.link})` : c.hex;
}
export function parseLinked(text: string): LinkedColour | null {
	const m = /^\s*#?([0-9a-fA-F]{6})(?:\s*\((.+)\))?\s*$/.exec(text);
	if (!m) return null;
	return { hex: m[1].toLowerCase(), ...(m[2]?.trim() ? { link: m[2].trim() } : {}) };
}
/** What a linked colour draws as: the palette's colour of that name while it exists, else the stored hex. `missing` says the name has gone. */
export function resolveLinked(c: LinkedColour, palette: Palette | null): { hex: string; missing: boolean } {
	if (!c.link) return { hex: c.hex, missing: false };
	const found = palette?.colours.find((p) => p.name.toLowerCase() === c.link!.toLowerCase());
	return found ? { hex: found.hex, missing: false } : { hex: c.hex, missing: true };
}

/** Everforest Soft Dark's palette, built in and read-only (Theme Licences.md: sainnhe's Everforest, MIT). */
export const BUILTIN_PALETTE_NAME = "Everforest Soft Dark";
export const BUILTIN_PALETTE: Palette = {
	name: BUILTIN_PALETTE_NAME,
	colours: ([
		["bg_dim", "293136", "the panels"],
		["bg0", "333c43", "the editor and cards"],
		["bg1", "3a464c", "raised surfaces"],
		["bg2", "434f55", "hover and inactive selection"],
		["bg3", "4d5960", "borders"],
		["bg4", "555f66", "tool buttons"],
		["bg_red", "59464c", "error fill"],
		["bg_yellow", "55544a", "warning fill"],
		["bg_green", "48584e", "success fill"],
		["bg_blue", "3f5865", "information and selection fill"],
		["bg_purple", "544f5a", "important fill"],
		["fg", "d3c6aa", "body text"],
		["grey0", "7a8478", "icons at rest"],
		["grey1", "859289", "statistics"],
		["grey2", "9da9a0", "muted text"],
		["red", "e67e80", "errors"],
		["orange", "e69875", "emphasis"],
		["yellow", "dbbc7f", "warnings"],
		["green", "a7c080", "the accent"],
		["aqua", "83c092", "links"],
		["blue", "7fbbb3", "information"],
		["purple", "d699b6", "important"],
	] as const).map(([name, hex, description]) => ({ name, hex, description })).sort((a, b) => naturalCompare(a.name, b.name)),
};
