import { APPEARANCE_SIZE_RANGE, APPEARANCE_SIZE_STEP, appearanceKey, typeKey, type ProjectSettings } from "../../app/settings";
import { FAMILY_INFO, FONT_FAMILIES, nearestWeight, type FontFamily } from "../../core/fontFamilies";
import { FOLLOW, styleOf, type StyleFont, type TypeStyleId } from "../../core/typeStyles";
import { button } from "../kit/button";
import { el } from "../kit/dom";
import { attachTooltip } from "../kit/tooltip";
import { settingLabel } from "../screens/settingNames";
import { navIcon } from "../kit/navIcons";
import { noticeIcon } from "../kit/noticeIcons";
import { SQUARE_ROUNDED_PATH } from "../kit/squareRounded";
import { REGIONS, REGION_LABELS, REGION_SECTIONS, NOTICE_SECTIONS, SECTION_LABELS, contrastFlag, contrastRatio, listedOn, shownElsewhere, type Region, type RegionSection, type SpecimenView } from "./regions";
import type { SandboxState } from "./sandboxState";
import { actionIcon } from "../kit/actionIcons";
import { TYPE_ROWS, resolveRow, rowListedOn, type TypeRow } from "./typeRows";

/** The sample notices' kinds, each raised through the real notice component on request (decision 186). */
export const SAMPLE_NOTICE_KINDS = ["error", "warning", "information", "success"] as const;

export interface ControlsActions {
	/** Why Save can't write, or null. */
	saveBlocked(): string | null;
	save(): void;
	copy(): void;
	close(): void;
	/** The selector's entries (built-in themes, then the project's, then palettes that have no theme yet) and the one chosen. */
	themeChoices(): { value: string; label: string; group: string }[];
	chosenTheme(): string;
	chooseTheme(value: string): void;
	/** Opens the palette picker on a region's chip; `chosen` is called with the palette colour's name. */
	pickColour(regionId: string, anchor: HTMLElement): void;
	/** The sandbox changed: repaint the page. */
	changed(what: "type" | "colour"): void;
	/** The tab shown changed (the notices tab shows its samples while it is open; only the storytelling section has it). */
	tab(id: TabId): void;
	/** The panel widths tab's content: Settings' own widths controls over the sandbox's widths. */
	widths(): HTMLElement;
}

export type TabId = "text styles" | "colours" | "notices" | "panel widths";

/** A colour chip: the app's rounded-box shape (the special-characters button's own path), filled with the region's colour and edged in the border colour so a dark chip shows on the card. */
function chip(hex: string): SVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("aria-hidden", "true");
	svg.classList.add("sf-tm-swatch");
	const path = document.createElementNS(ns, "path");
	path.setAttribute("d", SQUARE_ROUNDED_PATH);
	svg.append(path);
	paintChip(svg, hex);
	return svg;
}
const paintChip = (svg: Element, hex: string): void => void ((svg.firstElementChild as SVGElement).style.fill = `#${hex}`);

const SAVE_TIP = "Save this theme to the project, and these panel widths to this computer.";

const ratioText = (r: number): string => `${(Math.floor(r * 10) / 10).toFixed(1)}:1`;

/**
 * The controls card (Brief 25 §3, decision 188, from the mock-ups): the theme's name, three short buttons and a reset at the top, always visible;
 * below, three sections that open and close (fonts, text styles, colours), scrolling. Labels follow Settings' conventions (lowercase), and the
 * controls are Settings' own classes. The page is the preview, so there is no preview column.
 */
export function buildControls(state: SandboxState, actions: ControlsActions): { element: HTMLElement; refresh(): void; refreshApply(): void; refreshWidths(): void; setView(view: SpecimenView): void; showTab(id: TabId): void } {
	let view: SpecimenView = { side: "storytelling", tab: "novel", history: false };
	const settings = state.settings as unknown as Record<string, unknown>;
	const root = el("div", { class: "sf-tm-controls", attrs: { role: "region", "aria-label": "Theme mode controls" } });

	// ---- the top, always visible: the theme selector, then Save, Copy and Close (Brief 26)
	const selector = el("select", { class: "sf-field sf-tm-name sf-tm-selector", attrs: { "aria-label": "theme", title: "The theme this project uses" } });
	const fillSelector = (): void => {
		const choices = actions.themeChoices();
		const groups = [...new Set(choices.map((c) => c.group))];
		selector.replaceChildren(...groups.map((g) => el("optgroup", { attrs: { label: g } }, ...choices.filter((c) => c.group === g).map((c) => el("option", { text: c.label, attrs: { value: c.value } })))));
		selector.value = actions.chosenTheme();
	};
	selector.addEventListener("change", () => {
		const wanted = selector.value;
		selector.value = actions.chosenTheme(); // stays until the choice is made (it may ask first)
		actions.chooseTheme(wanted);
	});
	const save = button({ iconElement: actionIcon("save"), name: "Save", tooltip: SAVE_TIP, onClick: () => actions.save() });
	const copy = button({ label: "Copy", tooltip: "Copy this theme as Markdown", onClick: () => actions.copy() });
	const close = button({ iconElement: actionIcon("close"), name: "Close", tooltip: "Leave the theme mode", onClick: () => actions.close() });
	const refreshApply = (): void => {
		const why = actions.saveBlocked();
		save.disabled = !!why;
		attachTooltip(save, why ? `${SAVE_TIP} (${why})` : SAVE_TIP);
	};
	const top = el("div", { class: "sf-tm-top" }, selector, el("div", { class: "sf-tm-buttons" }, save, copy, close));
	fillSelector();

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
			const fontOnly = row.kind === "style" && row.fontOnly; // the data bar's name: its weight and size are fixed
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
			if (fontOnly) {
				rowControls.push({ row, redraw: () => redrawers.forEach((f) => f()) });
				return el("div", { class: "sf-tm-row" }, label, line);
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
	const styles = TYPE_ROWS.filter((r) => r.kind !== "base").map((row) => ({ row, element: typeRow(row) }));

	// ---- colours
	const colourRows = new Map<string, { element: HTMLElement; where: HTMLElement; input: HTMLInputElement; swatch: Element; ratio: HTMLElement; link: HTMLElement; region: Region }>();
	const showLink = (id: string, link: HTMLElement): void => {
		const name = state.links[id];
		const gone = state.missing(id);
		link.textContent = name ? (gone ? `${name} is gone from the palette; the stored colour is used` : name) : "not from the palette";
		link.classList.toggle("is-missing", gone);
		link.hidden = false;
	};
	const refreshRatios = (): void => {
		for (const { ratio, region } of colourRows.values()) {
			if (!region.contrast) continue;
			const r = contrastRatio(state.colours[region.contrast.text], state.colours[region.contrast.on]);
			ratio.textContent = ratioText(r);
			ratio.classList.toggle("is-low", contrastFlag(r, region.contrast.large));
			ratio.title = `${region.contrast.text} on ${region.contrast.on}${contrastFlag(r, region.contrast.large) ? ": under " + (region.contrast.large ? "3" : "4.5") + ":1" : ""}`;
		}
	};
	const colourRow = (region: Region): void => {
		const input = el("input", { class: "sf-field sf-tm-hex", attrs: { type: "text", "aria-label": `${REGION_LABELS[region.id]} colour`, title: region.id, spellcheck: "false", maxlength: "7" } });
		input.value = state.colours[region.id];
		const swatch = chip(state.colours[region.id]);
		const ratio = el("span", { class: "sf-tm-ratio" });
		const link = el("span", { class: "sf-tm-link sf-muted" });
		showLink(region.id, link);
		swatch.removeAttribute("aria-hidden"); // the chip is a control now, so it must be heard
		swatch.setAttribute("role", "button");
		swatch.setAttribute("tabindex", "0");
		swatch.setAttribute("aria-label", `Choose ${REGION_LABELS[region.id]} from the palette`);
		swatch.classList.add("sf-tm-swatch--pick");
		attachTooltip(swatch as unknown as HTMLElement, "Choose a colour from the palette");
		const pick = (): void => actions.pickColour(region.id, swatch as unknown as HTMLElement);
		swatch.addEventListener("click", pick);
		swatch.addEventListener("keydown", (e) => {
			if ((e as KeyboardEvent).key === "Enter" || (e as KeyboardEvent).key === " ") {
				e.preventDefault();
				pick();
			}
		});
		const where = el("span", { class: "sf-tm-notshown sf-muted" });
		const names = el("span", { class: "sf-tm-regionname" }, el("span", { class: "sf-tm-regionid", text: REGION_LABELS[region.id], attrs: { title: region.id } }), where);
		const element = el("div", { class: "sf-tm-colour", dataset: { region: region.id } }, names, swatch, ratio, link); // no hex here: a colour is chosen from the palette (decision 200)
		colourRows.set(region.id, { element, where, input, swatch, ratio, link, region });
	};
	REGIONS.forEach(colourRow);
	/** A tab's groups, holding only the rows the section in view draws (a group with none is left out). */
	const blocksFor = (sections: readonly RegionSection[]): HTMLElement[] =>
		sections.flatMap((section) => {
			const rows = [...colourRows.values()].filter(({ region }) => region.section === section && listedOn(region, view));
			return rows.length ? [el("div", { class: "sf-tm-groupname", text: SECTION_LABELS[section] }), ...rows.map((r) => r.element)] : [];
		});
	/** Marks the rows the library side's open tab doesn't draw with the tabs that do. */
	const refreshWhere = (): void => {
		for (const { element, where, region } of colourRows.values()) {
			const elsewhere = shownElsewhere(region, view);
			where.textContent = elsewhere ?? "";
			where.hidden = !elsewhere;
			element.classList.toggle("is-muted", !!elsewhere);
		}
	};
	refreshWhere();

	// ---- the four tabs (decisions 191 and 194): a fixed row under the top, the content of the chosen one scrolling. They work as Settings' sub-tabs do, as icons alone.
	// The notices tab is the storytelling section's alone (Kenny, 23 December 2026): its sample page is in the chapter.
	const TABS: Array<{ id: TabId; icon: () => Element; rows: () => HTMLElement[]; only?: SpecimenView["side"] }> = [
		{ id: "text styles", icon: () => navIcon("keyboard", "28px"), rows: () => [el("div", { class: "sf-tm-groupname", text: "default fonts" }), ...fonts, el("div", { class: "sf-tm-groupname", text: "font choices" }), ...styles.filter(({ row }) => rowListedOn(row, view.side)).map((s) => s.element)] },
		{ id: "colours", icon: () => navIcon("dashboard", "28px"), rows: () => blocksFor(REGION_SECTIONS) },
		{ id: "notices", icon: () => noticeIcon("warning", 28), rows: () => blocksFor(NOTICE_SECTIONS), only: "storytelling" },
		{ id: "panel widths", icon: () => navIcon("settings", "28px"), rows: () => [actions.widths()] },
	];
	const offered = (i: number): boolean => !TABS[i].only || TABS[i].only === view.side;
	let tab = 0;
	const tabRow = el("div", { class: "sf-tm-tabs", attrs: { role: "tablist", "aria-label": "Theme mode sections" } });
	const panel = el("div", { class: "sf-tm-body sf-scroll", attrs: { id: "sf-tm-panel", role: "tabpanel" } });
	const tabButtons = TABS.map((t, i) =>
		el("button", {
			class: "sf-tab sf-tm-tab",
			dataset: { tab: t.id },
			attrs: { type: "button", role: "tab", "aria-controls": "sf-tm-panel", "aria-label": settingLabel(t.id) },
			on: {
				click: () => show(i),
				keydown: (e) => {
					const next = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
					if (!next) return;
					e.preventDefault();
					let to = i;
					do to = (to + next + TABS.length) % TABS.length;
					while (!offered(to));
					show(to);
					tabButtons[tab].focus();
				},
			},
		}, t.icon()),
	);
	tabButtons.forEach((b, i) => attachTooltip(b, `Show the ${settingLabel(TABS[i].id)}`));
	function show(i: number, announce = true): void {
		tab = i;
		tabButtons.forEach((b, j) => {
			b.classList.toggle("is-active", j === i);
			b.setAttribute("aria-selected", String(j === i));
			b.tabIndex = j === i ? 0 : -1;
		});
		panel.setAttribute("aria-label", settingLabel(TABS[i].id));
		panel.replaceChildren(...TABS[i].rows());
		panel.scrollTop = 0;
		if (announce) actions.tab(TABS[i].id);
	}
	tabRow.append(...tabButtons);
	show(0, false);
	root.append(top, tabRow, panel);

	refreshRatios();
	refreshApply();
	return {
		element: root,
		refresh: () => {
			fillSelector();
			for (const r of rowControls) r.redraw();
			for (const { input, swatch, link, region } of colourRows.values()) {
				input.value = state.colours[region.id];
				input.removeAttribute("aria-invalid");
				paintChip(swatch, state.colours[region.id]);
				showLink(region.id, link);
			}
			refreshRatios();
		},
		refreshApply,
		refreshWidths: () => {
			if (TABS[tab].id === "panel widths") panel.replaceChildren(actions.widths());
		},
		/** The section, the library's tab or the history changed: the rows follow, on the same tab of the card and at the same place in it. A tab the new section doesn't have gives way to the colours. */
		setView: (next) => {
			if (next.side === view.side && next.tab === view.tab && next.history === view.history) return;
			view = next;
			refreshWhere();
			tabButtons.forEach((b, i) => (b.hidden = !offered(i)));
			if (!offered(tab)) return show(TABS.findIndex((t) => t.id === "colours"));
			const top = panel.scrollTop;
			panel.replaceChildren(...TABS[tab].rows());
			panel.scrollTop = top;
		},
		showTab: (id) => show(TABS.findIndex((t) => t.id === id)),
	};
}

export type { ProjectSettings };
