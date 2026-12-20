/**
 * The chosen theme at work (Brief 26, decisions 196 to 198): a theme file (or the built-in) becomes the colours and type of the whole app. Colours are
 * the same inline `--purpose-*` literals the theme mode's sandbox sets (inline outranks every `:root[data-…-colour]` rule); type is the settings the
 * appearance layer reads, overlaid in memory, never written. A project with no `theme` key is untouched: nothing here runs for it.
 */
import { DEFAULT_PROJECT_SETTINGS, type ProjectSettings } from "../app/settings";
import type { ThemeFile, ThemeLibrary } from "../app/themeLibrary";
import { BUILTIN_PALETTE, BUILTIN_PALETTE_NAME, resolveLinked, type Palette } from "../core/palette";
import { applyAppearance } from "./appearance";
import { DEFAULT_COLOURS, DEFAULT_LINKS } from "./theme/themeModeDefaults";
import { REGIONS } from "./themeMode/regions";
import { ALL_KEYS, parseThemeText } from "./themeMode/typeRows";

export interface LoadedTheme {
	name: string;
	builtin: boolean;
	file: ThemeFile | null;
	palette: Palette;
	/** Every region's drawn hex. */
	colours: Record<string, string>;
	links: Record<string, string | undefined>;
	fallback: Record<string, string>;
	/** The project's settings with this theme's type values laid over them. */
	settings: ProjectSettings;
	/** Regions whose file value wasn't a hex (they use Everforest's). */
	badColours: string[];
	/** Regions linked to a palette name that has gone (their stored hex is used). */
	missing: string[];
	/** The named palette isn't in the project. */
	paletteMissing: boolean;
}

const PREFIX = "--purpose-";

function typeDefaults(base: ProjectSettings): ProjectSettings {
	const s = structuredClone(base) as ProjectSettings;
	for (const k of ALL_KEYS) (s as unknown as Record<string, unknown>)[k] = DEFAULT_PROJECT_SETTINGS[k];
	return s;
}

export function builtinTheme(base: ProjectSettings): LoadedTheme {
	return { name: BUILTIN_PALETTE_NAME, builtin: true, file: null, palette: BUILTIN_PALETTE, colours: { ...DEFAULT_COLOURS }, links: { ...DEFAULT_LINKS }, fallback: { ...DEFAULT_COLOURS }, settings: typeDefaults(base), badColours: [], missing: [], paletteMissing: false };
}

export function loadThemeFile(file: ThemeFile, lib: ThemeLibrary | null, base: ProjectSettings): LoadedTheme {
	const parsed = parseThemeText(file.text, file.name, DEFAULT_PROJECT_SETTINGS);
	const named = parsed.palette;
	let palette: Palette | null = named.toLowerCase() === BUILTIN_PALETTE_NAME.toLowerCase() ? BUILTIN_PALETTE : (lib?.paletteNamed(named)?.palette ?? null);
	const paletteMissing = !palette && !!named;
	palette ??= named ? { name: named, colours: [] } : BUILTIN_PALETTE;
	const colours: Record<string, string> = {};
	const links: Record<string, string | undefined> = {};
	const fallback: Record<string, string> = {};
	const missing: string[] = [];
	for (const region of REGIONS) {
		const stored = parsed.colours[region.id];
		if (!stored) {
			colours[region.id] = DEFAULT_COLOURS[region.id];
			continue;
		}
		const r = resolveLinked(stored, palette);
		colours[region.id] = r.hex;
		if (stored.link) {
			links[region.id] = stored.link;
			fallback[region.id] = stored.hex;
			if (r.missing) missing.push(region.id);
		}
	}
	const settings = typeDefaults(base);
	for (const [k, v] of Object.entries(parsed.settings)) (settings as unknown as Record<string, unknown>)[k] = v;
	return { name: parsed.name, builtin: false, file, palette, colours, links, fallback, settings, badColours: parsed.badColours, missing, paletteMissing };
}

/** The theme `project.md` names, or null when it names none (nothing is drawn or written for such a project). A name that finds no file draws the built-in, flagged. */
export function chosenTheme(lib: ThemeLibrary | null, stored: string | null, base: ProjectSettings): (LoadedTheme & { notFound?: boolean }) | null {
	if (!stored) return null;
	if (stored.toLowerCase() === BUILTIN_PALETTE_NAME.toLowerCase()) return builtinTheme(base);
	const file = lib?.findTheme(stored);
	if (!file) return { ...builtinTheme(base), notFound: true };
	return loadThemeFile(file, lib, base);
}

export function paintColours(colours: Readonly<Record<string, string>>, root: HTMLElement = document.documentElement): void {
	for (const region of REGIONS) for (const p of region.purposes) root.style.setProperty(PREFIX + p, `#${colours[region.id]}`);
}
export function clearColours(root: HTMLElement = document.documentElement): void {
	for (const region of REGIONS) for (const p of region.purposes) root.style.removeProperty(PREFIX + p);
}

/** Draws the chosen theme on the page, or leaves the page as the settings alone draw it (no theme chosen). */
export function applyChosenTheme(lib: ThemeLibrary | null, settings: ProjectSettings | undefined, root: HTMLElement = document.documentElement): LoadedTheme | null {
	if (!settings) return null;
	// The files aren't read yet: draw nothing new until they are (the library's load touches the settings again).
	if (!lib && settings.theme && settings.theme.toLowerCase() !== BUILTIN_PALETTE_NAME.toLowerCase()) return null;
	const chosen = chosenTheme(lib, settings.theme, settings);
	if (!chosen) {
		clearColours(root);
		return null;
	}
	paintColours(chosen.colours, root);
	applyAppearance(chosen.settings, root);
	return chosen;
}
