/**
 * The chosen theme at work (Brief 26, decisions 196 to 198): a theme file (or the built-in) becomes the colours and type of the whole app. Colours are
 * the same inline `--purpose-*` literals the theme mode's sandbox sets (inline outranks every `:root[data-…-colour]` rule); type is the settings the
 * appearance layer reads, overlaid in memory, never written. A project with no `theme` key is untouched: nothing here runs for it.
 *
 * Whatever a theme file doesn't hold (a region or a text style added since it was saved) isn't painted at all, so the project's own settings go on
 * drawing it, until the theme is next saved with the full set (Brief 27 §7). The same goes for a project that chose the built-in under its old name.
 */
import { DEFAULT_PROJECT_SETTINGS, type ProjectSettings } from "../app/settings";
import type { ThemeFile, ThemeLibrary } from "../app/themeLibrary";
import { BUILTIN_PALETTE, BUILTIN_PALETTE_NAME, builtinPaletteNamed, isBuiltinName, isLegacyBuiltinName, resolveLinked, type Palette } from "../core/palette";
import { applyAppearance } from "./appearance";
import { DEFAULT_COLOURS, DEFAULT_LINKS } from "./theme/themeModeDefaults";
import { REGIONS } from "./themeMode/regions";
import { ALL_KEYS, KEYS_1_14, parseThemeText } from "./themeMode/typeRows";

export interface LoadedTheme {
	name: string;
	builtin: boolean;
	file: ThemeFile | null;
	palette: Palette;
	/** Each region's drawn hex. One the theme says nothing about has no entry: the project's settings draw it. */
	colours: Record<string, string>;
	links: Record<string, string | undefined>;
	fallback: Record<string, string>;
	/** The project's settings with this theme's type values laid over them. */
	settings: ProjectSettings;
	/** Regions whose file value wasn't a hex (the project's settings draw them). */
	badColours: string[];
	/** Regions linked to a palette name that has gone (their stored hex is used). */
	missing: string[];
	/** The named palette isn't in the project. */
	paletteMissing: boolean;
}

const PREFIX = "--purpose-";

function typeDefaults(base: ProjectSettings, keys: readonly (keyof ProjectSettings)[] = ALL_KEYS): ProjectSettings {
	const s = structuredClone(base) as ProjectSettings;
	for (const k of keys) (s as unknown as Record<string, unknown>)[k] = DEFAULT_PROJECT_SETTINGS[k];
	return s;
}

/** The built-in theme. `legacy` is a project that chose it before the regions marked `since` existed: those stay as its settings draw them. Choosing it again in the theme mode stores the present name, and gives its true colours throughout. */
export function builtinTheme(base: ProjectSettings, legacy = false): LoadedTheme {
	const colours: Record<string, string> = { ...DEFAULT_COLOURS };
	const links: Record<string, string | undefined> = { ...DEFAULT_LINKS };
	const fallback: Record<string, string> = { ...DEFAULT_COLOURS };
	if (legacy) for (const region of REGIONS) if (region.since) for (const map of [colours, links, fallback]) delete map[region.id];
	return { name: BUILTIN_PALETTE_NAME, builtin: true, file: null, palette: BUILTIN_PALETTE, colours, links, fallback, settings: typeDefaults(base, legacy ? KEYS_1_14 : ALL_KEYS), badColours: [], missing: [], paletteMissing: false };
}

export function loadThemeFile(file: ThemeFile, lib: ThemeLibrary | null, base: ProjectSettings): LoadedTheme {
	const parsed = parseThemeText(file.text, file.name, DEFAULT_PROJECT_SETTINGS);
	const named = parsed.palette;
	let palette: Palette | null = builtinPaletteNamed(named) ?? lib?.paletteNamed(named)?.palette ?? null;
	const paletteMissing = !palette && !!named;
	palette ??= named ? { name: named, colours: [] } : BUILTIN_PALETTE;
	const colours: Record<string, string> = {};
	const links: Record<string, string | undefined> = {};
	const fallback: Record<string, string> = {};
	const missing: string[] = [];
	for (const region of REGIONS) {
		const stored = parsed.colours[region.id];
		if (!stored) continue;
		const r = resolveLinked(stored, palette);
		colours[region.id] = r.hex;
		if (stored.link) {
			links[region.id] = stored.link;
			fallback[region.id] = stored.hex;
			if (r.missing) missing.push(region.id);
		}
	}
	const settings = structuredClone(base) as ProjectSettings;
	for (const [k, v] of Object.entries(parsed.settings)) (settings as unknown as Record<string, unknown>)[k] = v;
	return { name: parsed.name, builtin: false, file, palette, colours, links, fallback, settings, badColours: parsed.badColours, missing, paletteMissing };
}

/** The theme `project.md` names, or null when it names none (nothing is drawn or written for such a project). A name that finds no file draws the built-in, flagged. */
export function chosenTheme(lib: ThemeLibrary | null, stored: string | null, base: ProjectSettings): (LoadedTheme & { notFound?: boolean }) | null {
	if (!stored) return null;
	if (isBuiltinName(stored)) return builtinTheme(base, isLegacyBuiltinName(stored));
	const file = lib?.findTheme(stored);
	if (!file) return { ...builtinTheme(base), notFound: true };
	return loadThemeFile(file, lib, base);
}

export function paintColours(colours: Readonly<Record<string, string>>, root: HTMLElement = document.documentElement): void {
	for (const region of REGIONS) {
		const hex = colours[region.id];
		for (const p of region.purposes) hex ? root.style.setProperty(PREFIX + p, `#${hex}`) : root.style.removeProperty(PREFIX + p);
	}
}
export function clearColours(root: HTMLElement = document.documentElement): void {
	for (const region of REGIONS) for (const p of region.purposes) root.style.removeProperty(PREFIX + p);
}

/** Draws the chosen theme on the page, or leaves the page as the settings alone draw it (no theme chosen). */
export function applyChosenTheme(lib: ThemeLibrary | null, settings: ProjectSettings | undefined, root: HTMLElement = document.documentElement): LoadedTheme | null {
	if (!settings) return null;
	// The files aren't read yet: draw nothing new until they are (the library's load touches the settings again).
	if (!lib && settings.theme && !isBuiltinName(settings.theme)) return null;
	const chosen = chosenTheme(lib, settings.theme, settings);
	if (!chosen) {
		clearColours(root);
		return null;
	}
	paintColours(chosen.colours, root);
	applyAppearance(chosen.settings, root);
	return chosen;
}
