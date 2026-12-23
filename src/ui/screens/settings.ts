import { NUMBERING_STYLE_OPTIONS, type NumberingStyle } from "../../core/numberingStyle";
import { openWindowsNames } from "./summary";
import { settingLabel } from "./settingNames";
import type { AutomaticBackupFrequency } from "../../core/backup";
import { SESSION_LIMITS, setSetting, type ProjectSettings, type StoryKind } from "../../app/settings";
import { paletteIcon } from "../kit/paletteIcon";
import { mountPaletteMaker, type PaletteMaker } from "./paletteMaker";
import { button } from "../kit/button";
import { navIcon, type NavIconName } from "../kit/navIcons";
import { bringForward, openDialog } from "../kit/dialog";
import { el } from "../kit/dom";
import { typingSection } from "./typingSettings";
import { widthsSettings } from "./widthsSettings";
import type { AppModel } from "../model";

const PAGES = ["General", "Palettes", "Writing", "Sessions", "Backups"] as const;
type Page = (typeof PAGES)[number];
/** General and Writing are single entries with sub-pages across the top of their panes. Every colour and text style lives in the theme mode (decisions 198 and 205): the keys the old Appearance page wrote are still read, and never rewritten. */
const GENERAL_PAGES = ["general", "sidebar widths"] as const;
const WRITING_PAGES = ["typing behaviours", "names", "shortcodes", "special characters"] as const;
const SUB_PAGES: Partial<Record<Page, readonly string[]>> = { General: GENERAL_PAGES, Writing: WRITING_PAGES };
/** Each entry of the left-hand list has Kenny's icon (volcanicMole's Rounded Settings, Layout Dashboard, Keyboard and Clipboard Data, and the Back Up shield). */
const SETTINGS_ICONS: Partial<Record<Page, NavIconName>> = { General: "settings", Writing: "keyboard", Sessions: "clipboard", Backups: "backup" };
/** Pages whose icon is drawn by something other than a nav icon: the palette maker's stand-in (decision 198). */
const CUSTOM_ICON_PAGES: readonly Page[] = ["Palettes"];
const FREQUENCIES: Record<AutomaticBackupFrequency, string> = { "every-open": "Every time the project opens", daily: "Once a day", weekly: "Once a week" };

/**
 * The settings view (⌘,): numbering, backups, sessions, typing and the interface. Each change is written to `project.md` only when
 * the value really changes (decision 23), and each row says, quietly, where its value comes from.
 */
export function openSettings(model: AppModel): void {
	if (bringForward("settings")) return;
	const running = model.running;
	if (!running) return void model.notices.notify({ kind: "warning", text: "Open a project first." });
	const project = running.opened.project;
	const settings = running.settings;

	// Live: a settings file that can't be read, or is from a newer storyForge, switches the controls off while the dialog is open.
	const isOff = (): boolean => !!running.readOnlyReason || settings.readOnly;
	let off = isOff();
	// One rule for every redraw (decisions 96 and 99, and the dialog's own writes): everything is rebuilt except the controls in use. A text
	// box with focus and text not yet committed keeps its text, caret and focus; a control whose own change is still being saved isn't
	// replaced under the person's hand. Once that change lands the control shows the stored value, like the rest.
	const pending = new Set<HTMLElement>(); // controls whose own change is being saved
	const committed = new WeakMap<HTMLElement, string>(); // what a text box held when its change was made
	let started: HTMLElement | null = null; // the control whose event is being handled right now (set for the handler's synchronous part)
	const isControl = (n: unknown): n is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement => n instanceof HTMLInputElement || n instanceof HTMLSelectElement || n instanceof HTMLTextAreaElement;
	const isTextBox = (n: unknown): n is HTMLInputElement | HTMLTextAreaElement => n instanceof HTMLTextAreaElement || (n instanceof HTMLInputElement && n.type !== "checkbox" && n.type !== "radio" && n.type !== "button");
	const change = async <K extends keyof ProjectSettings>(key: K, value: ProjectSettings[K]): Promise<void> => {
		const origin = started;
		if (origin) {
			pending.add(origin);
			if (isTextBox(origin)) committed.set(origin, origin.value);
		}
		try {
			await model.guard(async () => {
				model.reportReplaced(await setSetting(project, settings, key, value), value);
				model.touch("settings", "library", "nav", "face");
			}, "save the setting");
		} finally {
			if (origin) pending.delete(origin);
			redraw();
		}
	};

	const select = <K extends keyof ProjectSettings>(key: K, label: string, options: [string, string][], toValue: (v: string) => ProjectSettings[K]): HTMLElement => {
		const input = el("select", { class: "sf-field sf-setting-control", attrs: { "aria-label": settingLabel(label) } }, ...options.map(([value, text]) => el("option", { text: settingLabel(text), attrs: { value } })));
		input.value = String(settings.values[key]);
		input.disabled = off;
		input.addEventListener("change", () => void change(key, toValue(input.value)));
		return row(label, input);
	};
	const check = (key: "hideSeriesPane" | "automaticBackup" | "showSessionReadout" | "typingSmartPunctuation" | "typingNameAutocorrect" | "typingShortcodes" | "typingShortcodeNames" | "typingSpecialCharactersButton" | "typewriterScrolling", label: string): HTMLElement => {
		const input = el("input", { attrs: { type: "checkbox", "aria-label": settingLabel(label) } });
		input.checked = settings.values[key];
		input.disabled = off;
		input.addEventListener("change", () => void change(key, input.checked));
		return row(label, input);
	};
	/** A whole-number field. Committed when it loses focus or Return is pressed; a value outside the range is put back. Blank means off, where `nullable`. */
	const number = (key: "sessionIdleMinutes" | "sessionMinShownMinutes" | "sessionEditingWpm", label: string, [lo, hi]: readonly [number, number], nullable = false): HTMLElement => {
		const input = el("input", { class: "sf-field sf-setting-control", attrs: { type: "number", min: String(lo), max: String(hi), step: "1", "aria-label": settingLabel(label), ...(nullable ? { placeholder: "off" } : {}) } });
		const current = settings.values[key];
		input.value = current === null ? "" : String(current);
		input.disabled = off;
		input.addEventListener("change", () => {
			const text = input.value.trim();
			const next = text === "" ? null : Number(text);
			const ok = next === null ? nullable : Number.isInteger(next) && next >= lo && next <= hi;
			if (!ok) return (committed.set(input, input.value), void redraw()); // refused: the box is put back, not kept as typed
			void change(key, next as never);
		});
		return row(label, input);
	};
	const row = (label: string, control: HTMLElement): HTMLElement => el("label", { class: "sf-setting-row" }, el("span", { class: "sf-setting-label", text: settingLabel(label) }), control);

	let page: Page = "General";
	let maker: PaletteMaker | null = null; // the Palettes page's one maker, kept for the dialog's life
	let subPage: string = GENERAL_PAGES[0]; // the sub-page of the page shown (General or Writing); the first when a page is chosen
	const body = el("div", { class: "sf-settings" });
	// Which control an event came from, for the synchronous part of its handler (change() reads it): a change, a click or Return in a box.
	for (const type of ["change", "click", "keydown"]) {
		body.addEventListener(type, (e) => {
			started = e.target as HTMLElement;
			setTimeout(() => (started = null), 0);
		}, true);
	}
	let heldBack = false; // a text box being typed in was left as it was: redraw once it loses focus
	let rebuilding = false;
	// Putting a focused box back in the page makes the browser forget what it held when focus began, so it would no longer announce a
	// change on Return or when focus leaves. A box put back therefore announces its own: if its text differs from what it had when
	// it was last focused or committed.
	const focusValue = new WeakMap<HTMLElement, string>();
	body.addEventListener("focusin", (e) => { if (!rebuilding && isTextBox(e.target)) focusValue.set(e.target, e.target.value); }, true);
	const armed = new WeakSet<HTMLElement>();
	const armChange = (box: HTMLInputElement | HTMLTextAreaElement): void => {
		if (armed.has(box)) return;
		armed.add(box);
		const fire = (): void => {
			if (box.value === focusValue.get(box)) return;
			focusValue.set(box, box.value);
			box.dispatchEvent(new Event("change", { bubbles: true }));
		};
		const onKey = (e: Event): void => { if ((e as KeyboardEvent).key === "Enter") fire(); };
		box.addEventListener("keydown", onKey);
		box.addEventListener("focusout", () => (box.removeEventListener("keydown", onKey), armed.delete(box), fire()), { once: true });
	};
	/** The controls the next redraw leaves alone. */
	const inUse = (): HTMLElement[] => {
		const kept = new Set<HTMLElement>([...pending].filter((c) => body.contains(c)));
		const a = document.activeElement;
		if (isTextBox(a) && body.contains(a) && committed.get(a) !== a.value) kept.add(a);
		return [...kept];
	};
	const redrawNow = (): void => {
		started = null;
		off = isOff();
		const numbering = Object.entries(NUMBERING_STYLE_OPTIONS) as [NumberingStyle, string][];
		const storyKind = (): HTMLElement => {
			const group = el("div", { class: "sf-swatches", attrs: { role: "radiogroup", "aria-label": settingLabel("This story is") } });
			for (const [choice, text] of [["series", "A series"], ["standalone", "One standalone novel"]] as [StoryKind, string][]) {
				const chosen = settings.values.storyKind === choice;
				const b = el("button", { class: `sf-swatch${chosen ? " is-chosen" : ""}`, dataset: { choice }, attrs: { type: "button", role: "radio", "aria-checked": String(chosen) }, text });
				b.disabled = off;
				b.addEventListener("click", () => void change("storyKind", choice).then(() => (choice === "series" && settings.values.hideSeriesPane ? change("hideSeriesPane", false) : undefined))); // a series always shows its series pane: switching to one switches the hiding off (Brief 19)
				group.append(b);
			}
			return el("div", { class: "sf-setting-row" }, el("span", { class: "sf-setting-label", text: settingLabel("This story is") }), group);
		};
		const windowsNamesRow = (): HTMLElement => el("div", { class: "sf-setting-row" }, el("span", { class: "sf-setting-label", text: settingLabel("Names Windows can't use") }), button({ label: "Show…", kind: "quiet", onClick: () => openWindowsNames(model) }));
		const pick = (m: Record<string, HTMLElement[]>): HTMLElement[] => m[subPage] ?? []; // the sub-page of General or Writing
		const paletteMakerPage = (): HTMLElement => {
		// One maker for the dialog's life: a redraw puts the same element back, so rows being edited are never lost.
		maker ??= mountPaletteMaker({ lib: () => model.themeLib, notify: (n) => model.notices.notify(n), writeBlocked: () => (running.readOnlyReason ?? (settings.readOnly || settings.frozen ? "settings can’t be changed" : null)) });
		return maker.element;
	};
	const pages: Record<Page, HTMLElement[]> = {
			General: pick({
				general: [
					section("Interface", [
						select("autoFocus", "Opens in", [["true", "storytelling"], ["false", "library"]], (v) => v === "true"),
						...(settings.values.storyKind === "standalone" ? [check("hideSeriesPane", "Hide the series pane (for one standalone book)")] : []), // only a standalone story can hide it (Brief 19)
					]),
					section("Story", [storyKind(), windowsNamesRow()]),
					section("Numbering", [
						select("seriesNumberingStyle", "Series numbering", numbering, (v) => v as NumberingStyle),
						select("chapterNumberingStyle", "Chapter numbering", numbering, (v) => v as NumberingStyle),
					]),
				],
				"sidebar widths": [section("Sidebar widths", [widthsSettings(model)])],
			}),
			Palettes: [paletteMakerPage()],
			Writing: pick(Object.fromEntries(Object.entries(typingSection({ settings: settings.values, off, change, check, select, notify: (text) => model.notices.notify({ kind: "warning", text }) })).map(([k, v]) => [k, [section("Typing", v)]]))),
			Sessions: [
				section("Sessions", [
					number("sessionIdleMinutes", "Session idle limit (minutes)", SESSION_LIMITS.idleMinutes),
					number("sessionMinShownMinutes", "Shortest session shown (minutes)", SESSION_LIMITS.minShownMinutes),
					number("sessionEditingWpm", "Count as editing below (words per minute)", SESSION_LIMITS.editingWpm, true),
				]),
				section("Display", [check("showSessionReadout", "Show the current session in the stats panel")]),
			],
			Backups: [
				section("Backups", [
					check("automaticBackup", "Back up automatically"),
					select("automaticBackupFrequency", "How often", Object.entries(FREQUENCIES), (v) => v as AutomaticBackupFrequency),
					el(
						"div",
						{ class: "sf-setting-row" },
						el("span", { class: "sf-setting-label", text: settingLabel("Everything in the project folder") }),
						button({
							label: "Back up everything now",
							disabled: off,
							onClick: () =>
								void model.guard(async () => {
									const result = await model.controller.manualBackup("full");
									model.notices.notify({ kind: "success", text: `Backed up ${result.fileCount} files to ${result.path}.`, actions: [{ label: "Reveal", onClick: () => void model.reveal(result.path), dismiss: false }] });
								}, "back up"),
						}),
					),
				]),
			],
		};
		const tabs = el("div", { class: "sf-settings-tabs", attrs: { role: "tablist", "aria-orientation": "vertical", "aria-label": "Settings sections" } });
		PAGES.forEach((p, i) => {
			const active = p === page;
			tabs.append(
				el("button", {
					class: `sf-settings-tab${active ? " is-active" : ""}`,
					dataset: { page: p },
					attrs: { type: "button", role: "tab", "aria-selected": String(active), "aria-controls": "sf-settings-page", tabindex: active ? "0" : "-1" },
					...(SETTINGS_ICONS[p] || CUSTOM_ICON_PAGES.includes(p) ? {} : { text: settingLabel(p) }),
					on: {
						click: () => (p !== page && (subPage = SUB_PAGES[p]?.[0] ?? ""), (page = p), redraw()),
						keydown: (e) => {
							const next = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
							if (!next) return;
							e.preventDefault();
							page = PAGES[(i + next + PAGES.length) % PAGES.length];
							subPage = SUB_PAGES[page]?.[0] ?? "";
							redraw();
							body.querySelector<HTMLElement>(".sf-settings-tab.is-active")?.focus();
						},
					},
				}, ...(SETTINGS_ICONS[p] ? [navIcon(SETTINGS_ICONS[p]!, "32px"), el("span", { class: "sf-settings-tab-label", text: settingLabel(p) })] : CUSTOM_ICON_PAGES.includes(p) ? [paletteIcon("32px"), el("span", { class: "sf-settings-tab-label", text: settingLabel(p) })] : [])), // Kenny's icons, drawn as in the Navigate menu
			);
		});
		const subList = SUB_PAGES[page] ?? [];
		const subtabs = el("div", { class: "sf-settings-subtabs", attrs: { role: "tablist", "aria-label": settingLabel(page) } });
		subList.forEach((p, i) => {
			const active = p === subPage;
			subtabs.append(
				el("button", {
					class: `sf-settings-subtab${active ? " is-active" : ""}`,
					dataset: { subpage: p },
					attrs: { type: "button", role: "tab", "aria-selected": String(active), "aria-controls": "sf-settings-page", tabindex: active ? "0" : "-1" },
					text: p,
					on: {
						click: () => ((subPage = p), redraw(), body.querySelector<HTMLElement>(".sf-settings-subtab.is-active")?.focus()),
						keydown: (e) => {
							const next = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
							if (!next) return;
							e.preventDefault();
							subPage = subList[(i + next + subList.length) % subList.length];
							redraw();
							body.querySelector<HTMLElement>(".sf-settings-subtab.is-active")?.focus();
						},
					},
				}),
			);
		});
		const pageKey = subList.length ? `${page}/${subPage}` : page;
		const panel = el("div", { class: "sf-settings-page sf-scroll", dataset: { key: pageKey }, attrs: { id: "sf-settings-page", role: "tabpanel", "aria-label": subList.length ? subPage : page } }, ...(off ? [el("p", { class: "sf-muted", text: running.readOnlyReason ?? settings.readOnlyReason })] : []), ...pages[page]);
		// The controls in use go back in place of their new twins (found by tag, type and name), with focus and caret.
		const keep = inUse().filter((c) => isControl(c));
		const focused = document.activeElement;
		const focusedInBody = !!focused && body.contains(focused);
		const caret = isTextBox(focused) ? { from: focused.selectionStart, to: focused.selectionEnd } : null;
		const twins: [HTMLElement, HTMLElement][] = [];
		for (const old of keep) {
			const label = old.getAttribute("aria-label");
			const twin = label ? [...panel.querySelectorAll<HTMLElement>(old.tagName)].find((n) => n.getAttribute("aria-label") === label && (n as HTMLInputElement).type === (old as HTMLInputElement).type) : undefined;
			if (twin) twins.push([old, twin]);
		}
		rebuilding = true;
		for (const [old, twin] of twins) twin.replaceWith(old);
		const before = body.querySelector<HTMLElement>(".sf-settings-page");
		const scroll = before && before.dataset.key === pageKey ? before.scrollTop : 0;
		const slider = document.activeElement instanceof HTMLInputElement && document.activeElement.type === "range" && body.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null;
		body.replaceChildren(tabs, el("div", { class: "sf-settings-pane" }, ...(subList.length ? [subtabs] : []), panel));
		if (slider) panel.querySelector<HTMLElement>(`input[type=range][aria-label="${slider}"]`)?.focus({ preventScroll: true }); // a key on a slider redraws the page: focus stays on its slider
		panel.scrollTop = scroll;
		body.querySelectorAll("select").forEach((s) => {
			if (s.getAttribute("aria-label") === settingLabel("Opens in") && !twins.some(([old]) => old === s)) s.value = String(settings.values.autoFocus);
		});
		if (twins.some(([old]) => old === focused)) {
			(focused as HTMLElement).focus({ preventScroll: true });
			if (caret && caret.from !== null && caret.to !== null) try { (focused as HTMLInputElement).setSelectionRange(caret.from, caret.to); } catch { /* a number box has no caret to put back */ }
		}
		else if (focusedInBody && isControl(focused)) {
			// A control that has just finished saving is redrawn like any other, and the page must not lose the author's place (decision 119):
			// focus goes to its new twin, found by tag, type and name. (Chromium drops focus to the page here; WebKit's timing hid it.)
			const label = focused.getAttribute("aria-label");
			const next = label ? [...panel.querySelectorAll<HTMLElement>(focused.tagName)].find((n) => n.getAttribute("aria-label") === label && (n as HTMLInputElement).type === focused.type) : undefined;
			if (next) {
				next.focus({ preventScroll: true });
				if (caret && caret.from !== null && caret.to !== null) try { (next as HTMLInputElement).setSelectionRange(caret.from, caret.to); } catch { /* a number box has no caret to put back */ }
			}
		}
		panel.scrollTop = scroll; // focus above can move the page; the author's place is kept
		rebuilding = false;
		for (const [old] of twins) if (isTextBox(old)) armChange(old);
		heldBack = twins.some(([old]) => isTextBox(old) && old === focused);
	};
	// No headers inside Settings' pages (round five): the sub-page buttons name them. The section keeps its name for the screen reader.
	const section = (title: string, rows: HTMLElement[], label = title): HTMLElement => el("section", { class: "sf-settings-section", attrs: { "aria-label": settingLabel(label) } }, ...rows);
	// A redraw never lands between the pointer going down on a control and coming up (Fix 8): the pressed tab would be replaced and the
	// click would land on nothing. It waits for the release, and runs just after the click.
	let pointerDown = false;
	let redrawWaiting = false;
	const redraw = (): void => {
		if (pointerDown) return void (redrawWaiting = true);
		redrawNow();
	};
	let holdTimer: ReturnType<typeof setTimeout> | undefined;
	const HOLD_LIMIT_MS = 1500; // an outside change is never held back longer than this, whatever happens to the pointer
	const release = (): void => {
		clearTimeout(holdTimer);
		if (!pointerDown) return;
		pointerDown = false;
		if (redrawWaiting) setTimeout(() => ((redrawWaiting = false), redraw()), 0);
	};
	body.addEventListener("pointerdown", () => ((pointerDown = true), clearTimeout(holdTimer), (holdTimer = setTimeout(release, HOLD_LIMIT_MS))), true);
	window.addEventListener("pointerup", release, true); // anywhere, including outside the window while the button is held
	window.addEventListener("pointercancel", release, true);
	window.addEventListener("blur", release);
	redrawNow();
	// Settings changed from outside (decision 96) redraw by the same rule: a text box being typed in is left as it is until it loses focus.
	const unsubscribe = model.subscribe("settings", redraw);
	body.addEventListener("focusout", () => {
		if (rebuilding || !heldBack) return;
		heldBack = false;
		setTimeout(redraw, 0);
	});
	const dialog = openDialog({
		title: "Settings",
		key: "settings",
		body,
		buttons: [{ label: "Done", kind: "primary", onClick: () => ((maker as PaletteMaker | null)?.dirty() ? ((maker as PaletteMaker).requestClose(() => dialog.close()), false) : undefined) }], // unsaved palette rows ask first (Save, Discard or Keep editing)
		focus: (panel) => panel.querySelector<HTMLElement>(".sf-settings-tab.is-active"),
		onClose: () => (unsubscribe(), clearTimeout(holdTimer), window.removeEventListener("pointerup", release, true), window.removeEventListener("pointercancel", release, true), window.removeEventListener("blur", release)),
	});
}
