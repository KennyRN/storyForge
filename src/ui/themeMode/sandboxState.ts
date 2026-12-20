import { DEFAULT_PROJECT_SETTINGS, type ProjectSettings } from "../../app/settings";
import { applyAppearance } from "../appearance";
import { REGIONS, type Region } from "./regions";
import { ALL_KEYS } from "./typeRows";
import { DEFAULT_COLOURS, DEFAULT_LINKS } from "../theme/themeModeDefaults";
import { BUILTIN_PALETTE, BUILTIN_PALETTE_NAME, resolveLinked, type Palette } from "../../core/palette";
import type { ThemeFile } from "../../app/themeLibrary";


const PREFIX = "--purpose-";

/** The colour a purpose draws as on the page right now, as six hex digits (read through a probe, so `var()` and `color-mix()` both resolve). */
export function measurePurpose(purpose: string, root: HTMLElement = document.documentElement): string {
	const probe = document.createElement("span");
	probe.style.cssText = `position:absolute;visibility:hidden;color:var(${PREFIX}${purpose})`;
	root.append(probe);
	const rgb = getComputedStyle(probe).color;
	probe.remove();
	const m = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(rgb);
	if (!m) return "000000";
	return [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("");
}

/**
 * The theme mode's sandbox (Brief 25): a working copy of the fonts and sizes (the whole `ProjectSettings`, edited only among the theme mode's own keys) and one
 * colour per region, with the "clean" point the leaving dialog compares against (entering, the last Apply or the last Copy). Nothing here is stored.
 */
export class SandboxState {
	name = "Everforest Soft Dark";
	colours: Record<string, string>;
	/** Brief 26: the palette colour a region is linked to (by name), and the hex stored beside it, used when the name has gone. */
	links: Record<string, string | undefined> = {};
	fallback: Record<string, string> = {};
	/** The theme's palette (the built-in until the author chooses another), and the theme file this state was read from (the compare-then-write's expectation), if any. */
	palette: Palette = BUILTIN_PALETTE;
	file: ThemeFile | null = null;
	/** True for the built-in theme itself (never overwritten: saving changes makes "(modified)"). */
	builtin = true;
	private clean = "";
	private cleanTheme = "";
	/** Something else that counts as a change against the clean point (the sandbox's panel widths): a string that differs when it does. */
	extra: () => string = () => "";

	constructor(
		readonly settings: ProjectSettings,
		startColours: Record<string, string>,
	) {
		this.colours = { ...startColours };
		this.markClean();
	}

	/** The project's current look, measured from the page: every region's value, the block-quote fill starting at the editor's background. */
	static measure(root: HTMLElement = document.documentElement): Record<string, string> {
		const out: Record<string, string> = {};
		for (const region of REGIONS) out[region.id] = measurePurpose(region.purposes[0], root);
		for (const region of REGIONS) if (region.startsAs) out[region.id] = out[region.startsAs];
		return out;
	}

	private snapshot(withExtra = true): string {
		return JSON.stringify({ n: this.name, p: [this.palette.name, this.palette.colours.map((c) => c.name + c.hex)], l: REGIONS.map((r) => this.links[r.id] ?? ""), c: REGIONS.map((r) => this.colours[r.id]), s: ALL_KEYS.map((k) => this.settings[k]), x: withExtra ? this.extra() : "" });
	}
	markClean(): void {
		this.clean = this.snapshot();
		this.cleanTheme = this.snapshot(false);
	}
	/** Whether the theme itself (colours, links, type, name) differs from the clean point, leaving the panel widths out: only these make a theme file. */
	get themeDirty(): boolean {
		return this.snapshot(false) !== this.cleanTheme;
	}
	get dirty(): boolean {
		return this.snapshot() !== this.clean;
	}

	/** Everforest Soft Dark itself: every font, size and colour as the app's defaults, every region linked to its built-in palette colour, the built-in palette. */
	reset(): void {
		for (const k of ALL_KEYS) (this.settings as unknown as Record<string, unknown>)[k] = DEFAULT_PROJECT_SETTINGS[k];
		this.colours = { ...DEFAULT_COLOURS };
		this.links = { ...DEFAULT_LINKS };
		this.fallback = { ...DEFAULT_COLOURS };
		this.palette = BUILTIN_PALETTE;
		this.file = null;
		this.builtin = true;
		this.name = BUILTIN_PALETTE_NAME;
	}

	/** Links a region to a palette colour: it follows the palette from now on. */
	link(id: string, colourName: string): void {
		const found = this.palette.colours.find((c) => c.name === colourName);
		if (!found) return;
		this.links[id] = colourName;
		this.fallback[id] = found.hex;
		this.colours[id] = found.hex;
	}
	/** A typed hex unlinks the region and gives it that value. */
	setHex(id: string, hex: string): void {
		delete this.links[id];
		delete this.fallback[id];
		this.colours[id] = hex;
	}
	/** True when the region is linked to a name the palette no longer has. */
	missing(id: string): boolean {
		const name = this.links[id];
		return !!name && resolveLinked({ hex: this.fallback[id] ?? this.colours[id], link: name }, this.palette).missing;
	}
	/** The palette changed (a colour edited, renamed or removed): every linked region follows; a gone name keeps its stored hex. */
	repalette(palette: Palette): void {
		this.palette = palette;
		for (const [id, name] of Object.entries(this.links)) {
			if (!name) continue;
			const r = resolveLinked({ hex: this.fallback[id] ?? this.colours[id], link: name }, palette);
			this.colours[id] = r.hex;
			if (!r.missing) this.fallback[id] = r.hex;
		}
	}

	/** Puts every region's literal on the page's root, inline. Inline custom properties outrank every `:root[data-…-colour]` rule, so the sandbox's values win. */
	paint(root: HTMLElement = document.documentElement): void {
		for (const region of REGIONS) this.paintRegion(region, root);
	}
	paintRegion(region: Region, root: HTMLElement = document.documentElement): void {
		const hex = this.colours[region.id];
		for (const p of region.purposes) {
			root.style.setProperty(PREFIX + p, `#${hex}`);
		}
	}
	/** Removes every purpose the sandbox set, however it is left. */
	unpaint(root: HTMLElement = document.documentElement): void {
		for (const region of REGIONS) for (const p of region.purposes) root.style.removeProperty(PREFIX + p);
	}
	/** Fonts and sizes, live. */
	paintType(root: HTMLElement = document.documentElement): void {
		applyAppearance(this.settings, root);
	}
}
