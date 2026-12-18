import { DEFAULT_PROJECT_SETTINGS, type ProjectSettings } from "../../app/settings";
import { applyAppearance } from "../appearance";
import { REGIONS, type Region } from "./regions";
import { ALL_KEYS } from "./typeRows";
import { DEFAULT_COLOURS } from "../theme/themeModeDefaults";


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
	private clean = "";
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

	private snapshot(): string {
		return JSON.stringify({ n: this.name, c: REGIONS.map((r) => this.colours[r.id]), s: ALL_KEYS.map((k) => this.settings[k]), x: this.extra() });
	}
	markClean(): void {
		this.clean = this.snapshot();
	}
	get dirty(): boolean {
		return this.snapshot() !== this.clean;
	}

	/** "Reset to Everforest Soft Dark": every font, size and colour back to the app's defaults. */
	reset(): void {
		for (const k of ALL_KEYS) (this.settings as unknown as Record<string, unknown>)[k] = DEFAULT_PROJECT_SETTINGS[k];
		this.colours = { ...DEFAULT_COLOURS };
		this.name = "Everforest Soft Dark";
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
