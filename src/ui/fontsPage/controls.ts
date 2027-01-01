import { APPEARANCE_SIZE_RANGE, APPEARANCE_SIZE_STEP, appearanceKey, typeKey, type FormattingKey, type ProjectSettings } from "../../app/settings";
import { FAMILY_INFO, FONT_FAMILIES, nearestWeight } from "../../core/fontFamilies";
import { TEMPER_COLOURS, temperColour, type TemperColour } from "../../core/temperColours";
import { FOLLOW, styleOf } from "../../core/typeStyles";
import { actionIcon } from "../kit/actionIcons";
import { button } from "../kit/button";
import { el } from "../kit/dom";
import { SQUARE_ROUNDED_PATH } from "../kit/squareRounded";
import { attachTooltip } from "../kit/tooltip";
import { temperCss } from "../theme/formatting";
import { COLOUR_ROWS, ROW_GROUPS, baseKey, baseOf, resolveRow, type TypeRow } from "./rows";

export interface ControlsActions {
	/** Why Save can't write, or null. */
	saveBlocked(): string | null;
	save(): void;
	reset(): void;
	close(): void;
	/** A font, weight, size or colour changed: redraw the sample. */
	changed(): void;
}

/** A colour's chip: the app's rounded box, filled with the colour. */
function chip(name: TemperColour): SVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("aria-hidden", "true");
	svg.classList.add("sf-fp-swatch");
	const path = document.createElementNS(ns, "path");
	path.setAttribute("d", SQUARE_ROUNDED_PATH);
	path.style.fill = temperCss(name);
	svg.append(path);
	return svg;
}

const BASE_NAMES = { interface: "Interface Font", sidebar: "Sidebar Font", writing: "Writing Font" } as const;

/** The Fonts page's one card: its name with Save and Close beside it, then one list, scrolling: the fonts, then the formatting colours, then Reset to Defaults. */
export function buildControls(values: ProjectSettings, actions: ControlsActions): { element: HTMLElement; refresh(): void; dispose(): void } {
	const settings = values as unknown as Record<string, unknown>;
	const redrawers: (() => void)[] = [];
	const refresh = (): void => {
		for (const redraw of redrawers) redraw();
	};

	const SAVE_TIP = "Save These Fonts to the Project";
	const save = button({ iconElement: actionIcon("save"), name: "Save", tooltip: SAVE_TIP, onClick: () => actions.save() });
	const close = button({ iconElement: actionIcon("close"), name: "Close", tooltip: "Close the Fonts Page", onClick: () => actions.close() });
	redrawers.push(() => {
		const why = actions.saveBlocked();
		save.disabled = !!why;
		attachTooltip(save, why ? `${SAVE_TIP} (${why})` : SAVE_TIP);
	});

	const typeRow = (row: TypeRow): HTMLElement => {
		const line = el("div", { class: "sf-fp-line" });
		const option = (value: string, text: string): HTMLOptionElement => el("option", { text, attrs: { value } });
		const changed = (): void => {
			refresh(); // a main font's rows follow it, and a font's weights are its own
			actions.changed();
		};
		if (row.kind === "base") {
			const key = baseKey(row.id);
			const font = el("select", { class: "sf-field sf-setting-control", attrs: { "aria-label": row.label } }, ...FONT_FAMILIES.map((f) => option(f, f)));
			redrawers.push(() => void (font.value = settings[key] as string));
			font.addEventListener("change", () => ((settings[key] = font.value), changed()));
			line.append(font);
		} else {
			const keyOf = (what: "Font" | "Weight" | "Size"): string => (row.kind === "part" ? appearanceKey(row.id, what) : typeKey(row.id, what));
			const weightOnly = row.kind === "style" && !!row.weightOnly;
			if (!weightOnly) {
				const font = el("select", { class: "sf-field sf-setting-control", attrs: { "aria-label": `${row.label} Font` } }, option(FOLLOW, BASE_NAMES[baseOf(row)]), ...FONT_FAMILIES.map((f) => option(f, f)));
				redrawers.push(() => void (font.value = settings[keyOf("Font")] as string));
				font.addEventListener("change", () => {
					settings[keyOf("Font")] = font.value;
					settings[keyOf("Weight")] = nearestWeight(resolveRow(values, row).family, settings[keyOf("Weight")] as number); // the weight is kept where the new font has it
					changed();
				});
				line.append(font);
			}
			const weight = el("select", { class: "sf-field sf-setting-control", attrs: { "aria-label": `${row.label} Weight` } });
			redrawers.push(() => {
				const look = resolveRow(values, row);
				weight.replaceChildren(...FAMILY_INFO[look.family].weights.map((w) => option(String(w), String(w))));
				weight.value = String(look.weight);
			});
			weight.addEventListener("change", () => ((settings[keyOf("Weight")] = Number(weight.value)), changed()));
			line.append(weight);
			if (!weightOnly) {
				const part = row.kind === "part";
				const [lo, hi] = part ? APPEARANCE_SIZE_RANGE[row.id] : styleOf(row.id).range;
				const slider = el("input", { class: "sf-slider sf-setting-control", attrs: { type: "range", min: String(lo), max: String(hi), step: String(part ? APPEARANCE_SIZE_STEP : 1), "aria-label": `${row.label} Size` } });
				const figure = el("span", { class: "sf-muted sf-setting-source" });
				const show = (): void => {
					figure.textContent = `${resolveRow(values, row).sizePx} px`;
					slider.setAttribute("aria-valuetext", figure.textContent);
				};
				redrawers.push(() => ((slider.value = String(settings[keyOf("Size")])), show()));
				slider.addEventListener("input", () => {
					settings[keyOf("Size")] = Math.round(Number(slider.value) * 1000) / 1000;
					show();
					actions.changed();
				});
				line.append(el("div", { class: "sf-fp-size" }, slider, figure));
			}
		}
		return el("div", { class: "sf-fp-row" }, el("span", { class: "sf-setting-label", text: row.label }), line);
	};

	// ---- the colour picker: Forge: Temper's own colours, in a list that floats beside the chip
	let picker: HTMLElement | null = null;
	let pickerFor: HTMLElement | null = null;
	const closePicker = (focus = false): void => {
		if (!picker) return;
		picker.remove();
		picker = null;
		pickerFor?.setAttribute("aria-expanded", "false");
		if (focus) pickerFor?.focus();
		document.removeEventListener("pointerdown", outside, true);
		document.removeEventListener("keydown", keys, true);
	};
	const outside = (e: Event): void => {
		if (!picker?.contains(e.target as Node) && !pickerFor?.contains(e.target as Node)) closePicker();
	};
	const keys = (e: KeyboardEvent): void => {
		if (e.key === "Escape") {
			e.stopPropagation();
			return closePicker(true);
		}
		if (e.key === "Tab") return closePicker(true);
		const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
		if (!step || !picker) return;
		e.preventDefault();
		const all = [...picker.querySelectorAll<HTMLElement>(".sf-fp-pick")];
		all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length].focus();
	};
	const openPicker = (key: FormattingKey, label: string, anchor: HTMLElement): void => {
		const same = pickerFor === anchor && !!picker;
		closePicker();
		if (same) return;
		const chosen = temperColour(values[key]);
		const list = el("div", { class: "sf-fp-picker sf-scroll", attrs: { role: "listbox", "aria-label": `${label} Colour` } });
		for (const name of TEMPER_COLOURS) {
			list.append(
				el("button", {
					class: `sf-fp-pick${name === chosen ? " is-selected" : ""}`,
					attrs: { type: "button", role: "option", tabindex: "-1", "aria-selected": String(name === chosen) },
					on: {
						click: () => {
							if (name !== chosen) settings[key] = name;
							closePicker(true);
							refresh();
							actions.changed();
						},
					},
				}, chip(name), el("span", { text: name })),
			);
		}
		document.body.append(list);
		const box = anchor.getBoundingClientRect();
		const height = Math.min(list.offsetHeight, window.innerHeight - 24);
		list.style.maxHeight = `${height}px`;
		list.style.top = `${box.bottom + 6 + height > window.innerHeight - 12 ? Math.max(12, box.top - 6 - height) : box.bottom + 6}px`;
		list.style.left = `${Math.max(12, Math.min(box.left, window.innerWidth - list.offsetWidth - 12))}px`;
		picker = list;
		pickerFor = anchor;
		anchor.setAttribute("aria-expanded", "true");
		list.querySelector<HTMLElement>(".is-selected")?.focus();
		document.addEventListener("pointerdown", outside, true);
		document.addEventListener("keydown", keys, true);
	};
	const colourRow = ({ key, label }: (typeof COLOUR_ROWS)[number]): HTMLElement => {
		const name = el("span");
		const pick = el("button", { class: "sf-button sf-button--default sf-fp-colour", dataset: { key }, attrs: { type: "button", "aria-haspopup": "listbox", "aria-expanded": "false" }, on: { click: () => openPicker(key, label, pick) } });
		redrawers.push(() => {
			const colour = temperColour(values[key]);
			name.textContent = colour;
			pick.replaceChildren(chip(colour), name);
			pick.setAttribute("aria-label", `${label} Colour: ${colour}`);
		});
		return el("div", { class: "sf-fp-row" }, el("span", { class: "sf-setting-label", text: label }), pick);
	};

	const group = (title: string, rows: HTMLElement[]): HTMLElement => el("section", { attrs: { "aria-label": title } }, el("h3", { class: "sf-fp-groupname", text: title }), ...rows);
	const list = el("div", { class: "sf-fp-body sf-scroll" },
		...ROW_GROUPS.map((g) => group(g.title, g.rows.map(typeRow))),
		group("Formatting Colours", COLOUR_ROWS.map(colourRow)),
		el("div", { class: "sf-fp-reset" }, button({ label: "Reset to Defaults", onClick: () => actions.reset() })),
	);
	list.addEventListener("wheel", () => closePicker(), { passive: true }); // not "scroll": focusing the button can scroll the list just before it opens
	const element = el("div", { class: "sf-fp-controls", attrs: { role: "region", "aria-label": "Fonts" } }, el("div", { class: "sf-fp-top" }, el("h2", { class: "sf-fp-title", text: "Fonts" }), save, close), list);
	refresh();
	return { element, refresh, dispose: () => closePicker() };
}
