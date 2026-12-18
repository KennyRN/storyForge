import { APPEARANCE_SIZE_RANGE, APPEARANCE_SIZE_STEP, appearanceKey, typeKey, type ProjectSettings } from "../../app/settings";
import { FAMILY_INFO, FONT_FAMILIES, nearestWeight, type FontFamily } from "../../core/fontFamilies";
import { FOLLOW, styleOf, type StyleFont, type TypeStyleId } from "../../core/typeStyles";
import { button } from "../kit/button";
import { openDialog } from "../kit/dialog";
import { el } from "../kit/dom";
import { attachTooltip } from "../kit/tooltip";
import { settingLabel } from "../screens/settingNames";
import { REGIONS, REGION_SECTIONS, contrastFlag, contrastRatio, parseHex, type Region } from "./regions";
import type { SandboxState } from "./sandboxState";
import { TYPE_ROWS, resolveRow, type TypeRow } from "./typeRows";

/** The sample notices' kinds, each raised through the real notice component on request (decision 186). */
export const SAMPLE_NOTICE_KINDS = ["error", "warning", "information", "success"] as const;

export interface ControlsActions {
	/** Why Apply can't write, or null. */
	applyBlocked(): string | null;
	apply(): void;
	copy(): void;
	close(): void;
	/** The sandbox changed: repaint the page. */
	changed(what: "type" | "colour"): void;
	showSampleNotices(): void;
}

const ratioText = (r: number): string => `${(Math.floor(r * 10) / 10).toFixed(1)}:1`;

/**
 * The controls card (Brief 25 §3, decision 188, from the mock-ups): the theme's name, three short buttons and a reset at the top, always visible;
 * below, three sections that open and close (fonts, text styles, colours), scrolling. Labels follow Settings' conventions (lowercase), and the
 * controls are Settings' own classes. The page is the preview, so there is no preview column.
 */
export function buildControls(state: SandboxState, actions: ControlsActions): { element: HTMLElement; refresh(): void; refreshApply(): void } {
	const settings = state.settings as unknown as Record<string, unknown>;
	const root = el("div", { class: "sf-tm-controls", attrs: { role: "region", "aria-label": "Theme mode controls" } });

	// ---- the top, always visible
	const name = el("input", { class: "sf-field sf-tm-name", attrs: { type: "text", "aria-label": "theme name", value: state.name, spellcheck: "false" } });
	name.value = state.name;
	name.addEventListener("input", () => (state.name = name.value));
	const apply = button({ label: "Apply type", tooltip: "Apply these fonts and sizes to this project", onClick: () => actions.apply() });
	const copy = button({ label: "Copy", tooltip: "Copy this theme as Markdown", onClick: () => actions.copy() });
	const close = button({ label: "Close", tooltip: "Leave the theme mode", onClick: () => actions.close() });
	const reset = button({
		label: "Reset to Everforest Soft Dark",
		tooltip: "Put every font, size and colour in the sandbox back to the app’s defaults",
		kind: "quiet",
		onClick: () => {
			if (!state.dirty) return doReset();
			const body = el("p", { text: "This puts every font, size and colour back to the defaults. What you have changed here and not applied or copied will be lost." });
			const dialog = openDialog({
				title: "Reset to Everforest Soft Dark?",
				key: "theme-reset",
				body,
				buttons: [
					{ label: "Keep editing", kind: "primary" },
					{ label: "Reset", onClick: () => (doReset(), void 0) },
				],
			});
			void dialog;
		},
	});
	const refreshApply = (): void => {
		const why = actions.applyBlocked();
		apply.disabled = !!why;
		attachTooltip(apply, why ? `Apply these fonts and sizes to this project (${why})` : "Apply these fonts and sizes to this project");
	};
	const top = el("div", { class: "sf-tm-top" }, name, el("div", { class: "sf-tm-buttons" }, apply, copy, close), reset);

	// ---- fonts and sizes
	const fontOption = (value: string, text: string): HTMLOptionElement => el("option", { text: settingLabel(text), attrs: { value } });
	const rowControls: { row: TypeRow; redraw: () => void }[] = [];
	const typeRow = (row: TypeRow): HTMLElement => {
		const label = el("span", { class: "sf-setting-label", text: settingLabel(row.label) });
		const line = el("div", { class: "sf-tm-line" });
		const keyOf = (what: "Font" | "Weight" | "Size"): string => (row.kind === "part" ? appearanceKey(row.id, what) : row.kind === "style" ? typeKey(row.id as TypeStyleId, what) : "");
		const redrawers: (() => void)[] = [];
		if (row.kind === "base") {
			const key = row.id === "interface" ? "typeInterfaceFont" : "typeWritingFont";
			const select = el("select", { class: "sf-field sf-setting-control", attrs: { "aria-label": settingLabel(row.label) } }, ...FONT_FAMILIES.map((f) => fontOption(f, f)));
			select.value = settings[key] as string;
			select.addEventListener("change", () => {
				settings[key] = select.value;
				actions.changed("type");
				for (const r of rowControls) r.redraw();
			});
			redrawers.push(() => (select.value = settings[key] as string));
			line.append(select);
		} else {
			const weightOnly = row.kind === "style" && row.weightOnly;
			const baseName = row.kind === "part" ? "Interface font" : row.group === "interface" ? "Interface font" : "Writing font";
			if (!weightOnly) {
				const font = el("select", { class: "sf-field sf-setting-control", attrs: { "aria-label": `${settingLabel(row.label)} font` } }, fontOption(FOLLOW, baseName), ...FONT_FAMILIES.map((f) => fontOption(f, f)));
				font.value = settings[keyOf("Font")] as string;
				font.addEventListener("change", () => {
					const picked = font.value as StyleFont;
					settings[keyOf("Font")] = picked;
					const family = resolveRow(state.settings, row).family;
					const kept = settings[keyOf("Weight")] as number;
					if (nearestWeight(family, kept) !== kept) settings[keyOf("Weight")] = nearestWeight(family, kept); // the weight goes with the author where the new font has it
					actions.changed("type");
					for (const r of rowControls) r.redraw();
				});
				redrawers.push(() => (font.value = settings[keyOf("Font")] as string));
				line.append(font);
			}
			const weight = el("select", { class: "sf-field sf-setting-control", attrs: { "aria-label": `${settingLabel(row.label)} weight` } });
			const fillWeights = (): void => {
				const family = resolveRow(state.settings, row).family as FontFamily;
				weight.replaceChildren(...FAMILY_INFO[family].weights.map((w) => el("option", { text: String(w), attrs: { value: String(w) } })));
				weight.value = String(nearestWeight(family, settings[keyOf("Weight")] as number));
			};
			fillWeights();
			weight.addEventListener("change", () => {
				settings[keyOf("Weight")] = Number(weight.value);
				actions.changed("type");
			});
			redrawers.push(fillWeights);
			line.append(weight);
			if (!weightOnly) {
				const part = row.kind === "part";
				const [lo, hi] = part ? APPEARANCE_SIZE_RANGE[row.id] : styleOf(row.id as TypeStyleId).range;
				const step = part ? APPEARANCE_SIZE_STEP : 1;
				const toText = (v: number): string => `${+(part ? v * 16 : v).toFixed(2)} px`;
				const slider = el("input", { class: "sf-slider sf-setting-control", attrs: { type: "range", min: String(lo), max: String(hi), step: String(step), "aria-label": `${settingLabel(row.label)} size` } });
				const value = el("span", { class: "sf-muted sf-setting-source", text: "" });
				const show = (): void => {
					slider.value = String(settings[keyOf("Size")]);
					value.textContent = toText(Number(slider.value));
					slider.setAttribute("aria-valuetext", value.textContent);
				};
				show();
				slider.addEventListener("input", () => {
					settings[keyOf("Size")] = Math.round(Number(slider.value) * 1000) / 1000;
					value.textContent = toText(Number(slider.value));
					slider.setAttribute("aria-valuetext", value.textContent);
					actions.changed("type");
				});
				redrawers.push(show);
				line.append(el("div", { class: "sf-tm-size" }, slider, value));
			}
		}
		rowControls.push({ row, redraw: () => redrawers.forEach((f) => f()) });
		return el("div", { class: "sf-tm-row" }, label, line);
	};
	const fonts = TYPE_ROWS.filter((r) => r.kind === "base").map(typeRow);
	const styles = TYPE_ROWS.filter((r) => r.kind !== "base").map(typeRow);

	// ---- colours
	const colourRows = new Map<string, { input: HTMLInputElement; swatch: HTMLElement; ratio: HTMLElement; region: Region }>();
	const refreshRatios = (): void => {
		for (const { ratio, region } of colourRows.values()) {
			if (!region.contrast) continue;
			const r = contrastRatio(state.colours[region.contrast.text], state.colours[region.contrast.on]);
			ratio.textContent = ratioText(r);
			ratio.classList.toggle("is-low", contrastFlag(r, region.contrast.large));
			ratio.title = `${region.contrast.text} on ${region.contrast.on}${contrastFlag(r, region.contrast.large) ? ": under " + (region.contrast.large ? "3" : "4.5") + ":1" : ""}`;
		}
	};
	const colourRow = (region: Region): HTMLElement => {
		const input = el("input", { class: "sf-field sf-tm-hex", attrs: { type: "text", "aria-label": `${region.id} colour`, spellcheck: "false", maxlength: "7" } });
		input.value = state.colours[region.id];
		const swatch = el("span", { class: "sf-tm-swatch", attrs: { "aria-hidden": "true" } });
		swatch.style.background = `#${state.colours[region.id]}`;
		const ratio = el("span", { class: "sf-tm-ratio" });
		input.addEventListener("input", () => {
			const hex = parseHex(input.value);
			if (!hex) return void input.setAttribute("aria-invalid", "true"); // the specimen keeps the last good colour
			input.removeAttribute("aria-invalid");
			state.colours[region.id] = hex;
			swatch.style.background = `#${hex}`;
			actions.changed("colour");
			refreshRatios();
		});
		input.addEventListener("blur", () => {
			if (!parseHex(input.value)) {
				input.value = state.colours[region.id]; // an unusable entry is put back when the box is left
				input.removeAttribute("aria-invalid");
			}
		});
		colourRows.set(region.id, { input, swatch, ratio, region });
		const names = el("span", { class: "sf-tm-regionname" }, el("span", { class: "sf-tm-regionid", text: region.id }), region.shown ? null : el("span", { class: "sf-tm-notshown sf-muted", text: "not shown here" }));
		const row = el("div", { class: `sf-tm-colour${region.shown ? "" : " is-muted"}` }, names, input, swatch, ratio);
		return row;
	};
	const colourBlocks: HTMLElement[] = [];
	for (const section of REGION_SECTIONS) {
		colourBlocks.push(el("div", { class: "sf-tm-groupname sf-muted", text: settingLabel(section) }));
		for (const region of REGIONS.filter((r) => r.section === section)) colourBlocks.push(colourRow(region));
		if (section === "NOTICES") colourBlocks.push(el("div", { class: "sf-tm-sample" }, button({ label: "Show sample notices", tooltip: "Raise one sample notice of each kind, in their real place", onClick: () => actions.showSampleNotices() })));
	}

	const section = (title: string, rows: HTMLElement[], open: boolean): HTMLElement => {
		const d = el("details", { class: "sf-tm-section" }, el("summary", { class: "sf-small-heading", text: settingLabel(title) }), el("div", { class: "sf-tm-sectionbody" }, ...rows));
		d.open = open;
		return d;
	};
	const body = el("div", { class: "sf-tm-body sf-scroll" }, section("Fonts", fonts, true), section("Text styles", styles, false), section("Colours", colourBlocks, false));
	root.append(top, body);

	function doReset(): void {
		state.reset();
		name.value = state.name;
		for (const r of rowControls) r.redraw();
		for (const { input, swatch, region } of colourRows.values()) {
			input.value = state.colours[region.id];
			input.removeAttribute("aria-invalid");
			swatch.style.background = `#${state.colours[region.id]}`;
		}
		actions.changed("type");
		actions.changed("colour");
		refreshRatios();
	}

	refreshRatios();
	refreshApply();
	return {
		element: root,
		refresh: () => {
			for (const r of rowControls) r.redraw();
			for (const { input, swatch, region } of colourRows.values()) {
				input.value = state.colours[region.id];
				swatch.style.background = `#${state.colours[region.id]}`;
			}
			refreshRatios();
		},
		refreshApply,
	};
}

export type { ProjectSettings };
