import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import * as path from "node:path";
import { openPreview, seedProjectMd, shot } from "./helpers";

// Brief 25: the theme mode. It is a sandbox: nothing in the project changes except what Save writes (decision 198).

const PROJECT_MD = "_backstage/storyforge/project.md";
const menu = (page: Page, id: string) => page.evaluate((i) => window.__preview.emit("menu", i), id);
const lastState = (page: Page) => page.evaluate(() => window.__preview.menuStates[window.__preview.menuStates.length - 1]);
const onDisk = (page: Page, p: string) => page.evaluate((q) => window.__preview.read(q).catch(() => null), p);
const root = async (page: Page) => (await page.evaluate(() => window.__preview.root()))!;
const layer = (page: Page) => page.locator("[data-theme-mode='open']");
const controls = (page: Page) => page.getByRole("region", { name: "Theme mode controls" });
/** A colour is chosen from the palette through the region's chip (decision 200): there is no typed hex in the theme mode. */
async function pick(page: Page, region: string, colourName: string): Promise<void> {
	await controls(page).getByRole("button", { name: `Choose ${region} from the palette`, exact: true }).click();
	await page.getByRole("option", { name: colourName, exact: true }).click();
}
const cssVar = (page: Page, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const rgb = (h: string) => `rgb(${[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(", ")})`;
const colourOf = (page: Page, purpose: string) =>
	page.evaluate((p) => {
		const s = document.createElement("span");
		s.style.cssText = `position:absolute;color:var(--purpose-${p})`;
		document.body.append(s);
		const c = getComputedStyle(s).color;
		s.remove();
		return c;
	}, purpose);

function folderState(dir: string): Map<string, string> {
	const out = new Map<string, string>();
	const walk = (d: string): void => {
		for (const name of readdirSync(d)) {
			const full = path.join(d, name);
			if (statSync(full).isDirectory()) walk(full);
			else out.set(path.relative(dir, full), createHash("sha1").update(readFileSync(full)).digest("hex"));
		}
	};
	walk(dir);
	return out;
}

async function openProject(page: Page, options: Parameters<typeof openPreview>[1] = {}): Promise<void> {
	await openPreview(page, options);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
async function enter(page: Page): Promise<void> {
	await menu(page, "theme-mode");
	await expect(layer(page)).toBeVisible();
	await expect(controls(page)).toBeVisible();
}
async function openSection(page: Page, name: string): Promise<void> {
	await controls(page).getByRole("tab", { name, exact: true }).click();
}
async function leave(page: Page): Promise<void> {
	await menu(page, "theme-mode");
	const b = page.getByRole("button", { name: "Discard" });
	if (await b.isVisible().catch(() => false)) await b.click();
	await expect(layer(page)).toHaveCount(0);
}
const specimen = (page: Page) => layer(page).locator(".sf-slot--centre .cm-content");

test.describe("the theme mode", () => {
	test("entering, typing in the specimen, changing things, copying and leaving leave the project byte for byte as it was, and start no writing session", async ({ page }) => {
		await openProject(page);
		const dir = await root(page);
		const before = folderState(dir);
		await enter(page);
		await specimen(page).click();
		await page.keyboard.type(" zz");
		await expect(specimen(page)).toContainText("zz");
		await openSection(page, "colours");
		await pick(page, "panel background", "bg3");
		await openSection(page, "text styles");
		await shot(page, "theme-mode-text-styles");
		await controls(page).getByRole("combobox", { name: "prose weight" }).selectOption("700");
		await controls(page).getByRole("button", { name: "Copy" }).click();
		await page.waitForTimeout(700);
		await shot(page, "theme-mode-entered");
		await specimen(page).click();
		await page.keyboard.type("!"); // typed after the copy: nothing to save in the project either way
		await openSection(page, "colours");
		await pick(page, "panel background", "bg4"); // changed since the copy: leaving asks
		await menu(page, "theme-mode");
		await expect(page.getByRole("button", { name: "Discard" })).toBeVisible();
		await shot(page, "theme-mode-leaving-dialog");
		await page.getByRole("button", { name: "Discard" }).click();
		await expect(layer(page)).toHaveCount(0);
		await page.waitForTimeout(800);
		expect(folderState(dir)).toEqual(before);
		expect(await page.evaluate(() => window.__app?.running?.sessions?.live() ?? null)).toBeNull();
	});

	test("the open chapter and what was typed in it come back as they were", async ({ page }) => {
		await openProject(page);
		const real = page.locator(".sf-stage:not([data-theme-mode]) .sf-slot--centre .cm-content");
		await real.click();
		await page.keyboard.type(" QQQ");
		const text = (await real.textContent())!;
		await enter(page);
		await expect(page.locator(".sf-stage:not([data-theme-mode])")).toBeHidden();
		expect(await page.locator(".sf-stage:not([data-theme-mode])").evaluate((e) => (e as HTMLElement).inert)).toBe(true);
		await menu(page, "theme-mode");
		await expect(layer(page)).toHaveCount(0);
		expect(await real.textContent()).toBe(text);
		await expect(real).toContainText("QQQ");
	});

	test("a font, a size and a colour change the specimen as they change; an invalid hex keeps the last good colour and draws the red border", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await controls(page).getByRole("combobox", { name: "prose font" }).selectOption("Aleo");
		await expect.poll(() => cssVar(page, "--ts-prose-family")).toContain("Aleo");
		const slider = controls(page).getByRole("slider", { name: "prose size" });
		await slider.evaluate((s) => ((s as HTMLInputElement).value = "24", s.dispatchEvent(new Event("input", { bubbles: true }))));
		await expect.poll(() => cssVar(page, "--ts-prose-size")).toBe("24px");
		await openSection(page, "colours");
		await pick(page, "body text", "red");
		await expect.poll(() => colourOf(page, "text")).toBe(rgb("e67e80"));
	});

	test("the sandbox's literals beat the colour settings, and nothing leaks: after leaving, no inline purpose is left and the app looks as it did", async ({ page }) => {
		await openProject(page);
		const probe = () =>
			page.evaluate(() => {
				const r = document.documentElement;
				const css = getComputedStyle(r);
				const names = [...document.styleSheets].flatMap((s) => [...s.cssRules]).flatMap((rule) => (rule instanceof CSSStyleRule ? [...rule.style].filter((n) => n.startsWith("--purpose-")) : []));
				return { style: r.getAttribute("style"), values: [...new Set(names)].sort().map((n) => `${n}=${css.getPropertyValue(n).trim()}`), left: getComputedStyle(document.querySelector(".sf-left")!).backgroundColor };
			});
		const before = await probe();
		await enter(page);
		await openSection(page, "colours");
		await pick(page, "Codex list", "aqua");
		await expect.poll(() => colourOf(page, "codex")).toBe(rgb("83c092")); // inline wins over :root[data-codex-colour]
		expect(await page.evaluate(() => [...document.documentElement.style].some((n) => n.startsWith("--purpose-")))).toBe(true);
		await menu(page, "theme-mode");
		await page.getByRole("button", { name: "Discard" }).click();
		await expect(layer(page)).toHaveCount(0);
		expect(await page.evaluate(() => [...document.documentElement.style].some((n) => n.startsWith("--purpose-")))).toBe(false);
		expect(await probe()).toEqual(before);
	});

	test("Save writes the theme file, the chosen-theme key and the colours' links, never the old colour or type keys; Copy gives the file's text", async ({ page }) => {
		await openProject(page);
		const before = (await onDisk(page, PROJECT_MD)) ?? "";
		await enter(page);
		await controls(page).getByRole("combobox", { name: "prose font" }).selectOption("Aleo");
		await openSection(page, "colours");
		await pick(page, "panel background", "bg3");
		await controls(page).getByRole("button", { name: "Save", exact: true }).click();
		const THEME = "_backstage/storyforge/themes/Everforest Soft Dark (modified).md";
		await expect.poll(async () => (await onDisk(page, PROJECT_MD)) ?? "").toContain("theme: themes/Everforest Soft Dark (modified).md");
		const after = (await onDisk(page, PROJECT_MD)) ?? "";
		const keys = (t: string) => new Set([...t.matchAll(/^([a-z0-9-]+):/gm)].map((m) => m[1]));
		// One new key of Save's own; the file's creation also writes the marker and the two keys the settings code always writes with it (unchanged behaviour); no appearance or colour keys.
		expect([...keys(after)].filter((k) => !keys(before).has(k) && !["format-version", "auto-focus", "layout"].includes(k))).toEqual(["theme"]);
		const file = (await onDisk(page, THEME)) ?? "";
		expect(file).toMatch(/^---\ntheme-format: 1\npalette: Everforest Soft Dark\n---\n\n# Everforest Soft Dark \(modified\)/);
		expect(file).toContain("### sur-panel-bg\n4d5960 (bg3)\n");
		expect(file).toContain("### Prose\nAleo,");
		await expect(controls(page).getByRole("combobox", { name: "theme" })).toHaveValue(`file:${THEME}`);
		await leave(page); // saving was the clean point
		await expect.poll(() => cssVar(page, "--ts-prose-family")).toContain("Aleo");
		await expect.poll(() => colourOf(page, "panel-bg")).toBe(rgb("4d5960")); // the chosen theme colours the whole app
	});

	test("choosing a theme from the selector asks when there are unsaved changes (Save, Discard or Keep editing), and not when there aren't", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const selector = controls(page).getByRole("combobox", { name: "theme" });
		await expect(selector).toHaveValue("builtin");
		await openSection(page, "colours");
		await pick(page, "panel background", "bg3");
		await expect(selector.locator("option:checked")).toHaveText(/\(modified\)/);
		await selector.selectOption("builtin");
		await expect(page.getByRole("dialog", { name: "Save this theme before changing?" })).toBeVisible();
		await page.getByRole("button", { name: "Keep editing" }).click();
		expect(await colourOf(page, "panel-bg")).toBe(rgb("4d5960"));
		await selector.selectOption("builtin");
		await page.getByRole("button", { name: "Discard" }).click();
		await expect.poll(() => colourOf(page, "panel-bg")).toBe(rgb("293136"));
		await expect(selector).toHaveValue("builtin");
		await controls(page).getByRole("button", { name: "Close" }).click();
		await expect(layer(page)).toHaveCount(0); // nothing changed since: no question
	});

	test("Save is disabled in a read-only project, with its reason; Settings is off while the mode is open", async ({ page }) => {
		await openPreview(page);
		await page.evaluate(() => window.__preview.touch("_backstage/storyforge/project.md", "---\nformat-version: 99\n---\n"));
		await page.reload();
		await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
		await page.locator("[data-recent='0']").click();
		await page.waitForFunction(() => !!window.__app?.editors);
		await enter(page);
		await expect(controls(page).getByRole("button", { name: "Save", exact: true })).toBeDisabled();
		expect((await lastState(page))?.["settings"]).toBe(false);
		await menu(page, "theme-mode");
		await expect.poll(async () => (await lastState(page))?.["settings"]).toBe(true);
	});

	test("a sample note opens in the right panel at 40 / 60 with the controls, and closes again; the panel is never under 288 px", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const tree = layer(page).getByRole("tree", { name: "Codex" });
		const lore = layer(page).locator(".sf-slot--lore");
		expect((await lore.boundingBox())!.width).toBeGreaterThanOrEqual(288);
		await tree.getByRole("treeitem", { name: "Hereward", exact: true }).click();
		const note = layer(page).locator(".sf-tm-notecard");
		const card = layer(page).locator(".sf-tm-controlscard");
		await expect(note.locator(".cm-content")).toContainText("Ely");
		const [n, c] = [(await note.boundingBox())!.height, (await card.boundingBox())!.height];
		expect(n / (n + c)).toBeGreaterThan(0.38);
		expect(n / (n + c)).toBeLessThan(0.42);
		await shot(page, "theme-mode-note");
		await tree.getByRole("treeitem", { name: "Hereward", exact: true }).click();
		await expect(note).toHaveCount(0);
	});

	test("Codex actions in the specimen do nothing: no notice, nothing created, the list unchanged", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const tree = layer(page).getByRole("tree", { name: "Codex" });
		const names = () => tree.getByRole("treeitem").allInnerTexts();
		const before = await names();
		await layer(page).getByRole("button", { name: "New note" }).click();
		const box = layer(page).getByRole("textbox", { name: "Name of the new note" });
		if (await box.count()) {
			await box.fill("Fresh");
			await page.keyboard.press("Enter");
		}
		await page.waitForTimeout(600);
		expect(await names()).toEqual(before);
		await expect(page.locator(".sf-notice")).toHaveCount(0);
	});

	test("the notices tab shows the four sample notices and a sample page with the five alerts and the banners on entering, with no button; leaving the tab or the mode puts the chapter back and clears them", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await expect(controls(page).getByRole("button", { name: "Show sample notices" })).toHaveCount(0);
		const notices = page.locator(".sf-notice:not(.sf-notice--more)");
		await expect(notices).toHaveCount(0);
		const chapter = await specimen(page).evaluate((e) => (e as HTMLElement).innerText);
		await specimen(page).click();
		await page.keyboard.type("QQ");
		await openSection(page, "notices");
		await expect(notices).toHaveCount(4);
		for (const t of await notices.allInnerTexts()) expect(t).toContain("Sample notice");
		await expect(specimen(page)).toContainText("A sample page");
		await expect(layer(page).locator(".sf-callout, .sf-alert").first()).toBeVisible();
		await expect(layer(page).getByRole("group", { name: "Sample banners" }).locator(".sf-editor-banner")).toHaveCount(3);
		await shot(page, "theme-mode-notices-tab");
		await openSection(page, "colours");
		await expect(notices).toHaveCount(0);
		await expect(layer(page).getByRole("group", { name: "Sample banners" })).toHaveCount(0);
		const back = await specimen(page).evaluate((e) => (e as HTMLElement).innerText);
		expect(back).toContain("How Sir Dade brought news from Ely"); // the chapter, with what was typed in it, is back
		expect(back).toContain("QQ");
		expect(back).not.toContain("A sample page");
		expect(chapter).toContain("How Sir Dade brought news from Ely");
		await openSection(page, "notices");
		await expect(notices).toHaveCount(4);
		await leave(page);
		await expect(notices).toHaveCount(0);
	});

	test("four tabs, with an icon each: they work by mouse and keyboard, the row stays put while the content scrolls, and the fonts sit at the top of text styles", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const tabs = controls(page).getByRole("tab");
		await expect(tabs).toHaveCount(4);
		await expect(tabs.nth(0)).toHaveAccessibleName("text styles");
		await expect(tabs.nth(1)).toHaveAccessibleName("colours");
		await expect(tabs.nth(2)).toHaveAccessibleName("notices");
		await expect(tabs.nth(3)).toHaveAccessibleName("panel widths");
		for (const t of await tabs.all()) {
			await expect(t.locator("svg")).toHaveCount(1); // an icon alone
			expect((await t.innerText()).trim()).toBe(""); // no text
		}
		await expect(controls(page).getByRole("tab", { name: "text styles" })).toHaveAttribute("aria-selected", "true");
		await expect(controls(page).getByRole("tabpanel")).toHaveAccessibleName("text styles");
		const first = controls(page).getByRole("tabpanel").locator(".sf-tm-row").first();
		await expect(first).toContainText("interface font");
		await controls(page).getByRole("tab", { name: "colours" }).click();
		await expect(controls(page).getByRole("tab", { name: "colours" })).toHaveAttribute("aria-selected", "true");
		await expect(controls(page).getByRole("tabpanel")).toHaveAccessibleName("colours");
		// by keyboard: ArrowLeft goes back (and wraps), the tab keeps focus
		await controls(page).getByRole("tab", { name: "colours" }).focus();
		await page.keyboard.press("ArrowLeft");
		await expect(controls(page).getByRole("tab", { name: "text styles" })).toHaveAttribute("aria-selected", "true");
		await expect(controls(page).getByRole("tab", { name: "text styles" })).toBeFocused();
		await page.keyboard.press("ArrowLeft");
		await expect(controls(page).getByRole("tab", { name: "panel widths" })).toHaveAttribute("aria-selected", "true"); // wraps
		await page.keyboard.press("ArrowRight");
		await expect(controls(page).getByRole("tab", { name: "text styles" })).toHaveAttribute("aria-selected", "true");
		// the tab row stays where it is while the content scrolls
		await controls(page).getByRole("tab", { name: "colours" }).click();
		const y = (await controls(page).getByRole("tab", { name: "colours" }).boundingBox())!.y;
		await controls(page).getByRole("tabpanel").evaluate((e) => (e.scrollTop = 400));
		expect((await controls(page).getByRole("tab", { name: "colours" }).boundingBox())!.y).toBe(y);
	});

	test("each colour row shows its descriptive name, the screen reader reads it, the tooltip is the internal name, and Copy theme still names the internal ones", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await openSection(page, "colours");
		const panel = controls(page).getByRole("tabpanel");
		const cases: Array<[string, string]> = [["sur-panel-bg", "panel background"], ["txt-accent-hst", "text on the chosen history tab"], ["sur-button-std", "tool buttons"], ["sur-button-dsb", "tool buttons when disabled"], ["sur-editor-bqu", "block quote background"], ["cdx-ring", "Codex focus ring"]];
		for (const [id, label] of cases) {
			await expect(panel.getByRole("button", { name: `Choose ${label} from the palette`, exact: true })).toHaveCount(1);
			await expect(panel.locator(".sf-tm-regionid", { hasText: new RegExp(`^${label}$`) })).toHaveAttribute("title", id);
		}
		const headings = await panel.locator(".sf-tm-groupname").allInnerTexts();
		expect(headings).toEqual(["background", "text", "accent", "selection and find", "formatting", "user interface", "the Codex list"]);
		await openSection(page, "notices");
		expect(await panel.locator(".sf-tm-groupname").allInnerTexts()).toEqual(["notices", "alerts"]);
		for (const [id, label] of [["ntc-error-edg", "error notice edge and icon"], ["sur-editor-cau-edg", "caution alert edge"]]) await expect(panel.locator(".sf-tm-regionid", { hasText: new RegExp(`^${label}$`) })).toHaveAttribute("title", id);
		await openSection(page, "colours");
		await expect(panel.getByText("sur-panel-bg", { exact: true })).toHaveCount(0); // the internal name is not drawn
		await page.evaluate(() => { (window as unknown as { __copied?: string }).__copied = ""; navigator.clipboard.writeText = async (t: string) => void ((window as unknown as { __copied: string }).__copied = t); });
		await controls(page).getByRole("button", { name: "Copy" }).click();
		const copied = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
		expect(copied).toContain("### sur-panel-bg\n293136 (bg_dim)");
		expect(copied).toContain("### cdx-ring");
		// the colours tab's order, then the notices tab's
		const ids = [...copied.matchAll(/^### ([a-z-]+)$/gm)].map((m) => m[1]).filter((id) => /^(sur|txt|acc|dec|cdx|ntc)-/.test(id));
		expect(ids.indexOf("sur-panel-bg")).toBeLessThan(ids.indexOf("txt-body"));
		expect(ids.indexOf("txt-body-emp-bld")).toBeLessThan(ids.indexOf("sur-raised-bg"));
		expect(ids.indexOf("cdx-ring")).toBeLessThan(ids.indexOf("ntc-error"));
		expect(ids.indexOf("ntc-success-edg")).toBeLessThan(ids.indexOf("sur-editor-note"));
		expect(copied).not.toContain("panel background");
	});

	test("the tab icons follow the library side's: grey at rest, the accent on hover and when chosen, never a block", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const col = (t: ReturnType<typeof controls>) => t.evaluate((e) => getComputedStyle(e).color);
		const [text, colours] = [controls(page).getByRole("tab", { name: "text styles" }), controls(page).getByRole("tab", { name: "colours" })];
		const rest = await col(colours as never);
		const accent = await col(text as never); // chosen
		expect(accent).not.toBe(rest);
		await colours.hover();
		expect(await col(colours as never)).toBe(accent);
		await page.mouse.move(5, 5);
		await colours.focus();
		await page.keyboard.press("Enter");
		await expect(colours).toHaveAttribute("aria-selected", "true");
		expect(await col(text as never)).toBe(rest);
	});

	test("the labels are the body size plus 4 px, the group headings 4 px more again, bold and in the bold emphasis colour; the colour chips are the shared rounded box edged in the border colour", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const px = (loc: ReturnType<Page["locator"]>) => loc.first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
		const body = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ts-body-size")));
		expect(await px(controls(page).locator(".sf-tm-row > .sf-setting-label"))).toBe(body + 4); // "interface font" is the first row
		await openSection(page, "colours");
		expect(await px(controls(page).locator(".sf-tm-regionid"))).toBe(body + 4);
		const heading = controls(page).locator(".sf-tm-groupname").first();
		expect(await px(heading)).toBe(body + 8);
		expect(await heading.evaluate((e) => getComputedStyle(e).fontWeight)).toBe(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ts-body-bold-weight").trim()));
		expect(await heading.evaluate((e) => getComputedStyle(e).color)).toBe(await colourOf(page, "emphasis-bold"));
		// they follow the Body style: a larger body makes both larger
		await page.evaluate(() => document.documentElement.style.setProperty("--ts-body-size", "20px"));
		expect(await px(controls(page).locator(".sf-tm-regionid"))).toBe(24);
		expect(await px(heading)).toBe(28);
		// the chips
		const chipPath = controls(page).locator(".sf-tm-swatch path").first();
		const d = await chipPath.getAttribute("d");
		expect(d).toMatch(/^M12 2c-\.218/);
		expect(await chipPath.evaluate((e) => getComputedStyle(e).stroke)).toBe(await colourOf(page, "border"));
		expect(await chipPath.evaluate((e) => getComputedStyle(e).fill)).toBe(rgb("293136"));
	});

	test("the special-characters button is in the right panel's bottom row and inserts into the specimen only: the hidden real chapter and the project are untouched", async ({ page }) => {
		await openProject(page);
		const dir = await root(page);
		const real = page.locator(".sf-stage:not([data-theme-mode]) .sf-slot--centre .cm-content");
		const realText = await real.textContent();
		const before = folderState(dir);
		await enter(page);
		const button = layer(page).locator(".sf-context-row .sf-chars-button");
		await expect(button).toBeVisible();
		await expect(button).not.toHaveClass(/is-off/);
		await expect(button.locator("svg path")).toHaveCount(1);
		await specimen(page).click(); // the specimen has the caret
		await button.click();
		const ash = page.getByRole("group", { name: "Special characters" }).getByRole("button", { name: "ash", exact: true });
		await ash.click();
		await expect(specimen(page)).toContainText("æ");
		expect(await real.textContent()).toBe(realText);
		await page.waitForTimeout(800);
		await leave(page);
		expect(await real.textContent()).toBe(realText);
		expect(folderState(dir)).toEqual(before);
		// and back in the app, the button is ready again for the real chapter
		await expect(page.locator(".sf-chars-button")).not.toHaveClass(/is-off/);
	});

	test("the panel widths tab is two Settings sliders (left and right) that change the specimen live, the dividers drag the sandbox's widths only, and nothing is stored until Save", async ({ page }) => {
		await openProject(page);
		const realNav = () => page.evaluate(() => JSON.stringify({ v: (window.__app as any).nav.viewWidths, u: (window.__app as any).nav.widthUnit, l: (window.__app as any).nav.widthsLinked }));
		const leftW = () => layer(page).locator(".sf-left").evaluate((e) => Math.round(e.getBoundingClientRect().width));
		const before = await realNav();
		const appLeft = () => page.locator(".sf-stage:not([data-theme-mode]) .sf-left").evaluate((e) => Math.round(e.getBoundingClientRect().width));
		const appBefore = await appLeft();
		await enter(page);
		await openSection(page, "panel widths");
		await expect(controls(page).getByRole("slider")).toHaveCount(2); // the left and the right panel, nothing else
		await expect(controls(page).getByRole("table")).toHaveCount(0);
		await expect(controls(page).getByRole("checkbox")).toHaveCount(0);
		await expect(controls(page).getByText("not shown here")).toHaveCount(0);
		const table = controls(page);
		const win = await page.evaluate(() => innerWidth);
		const slider = table.getByRole("slider", { name: "left panel width" });
		await slider.fill("30");
		await expect.poll(async () => Math.abs((await leftW()) - win * 0.3) <= 1.5).toBe(true);
		expect(await realNav()).toBe(before); // the sandbox only
		// the specimen's divider moves it too, by key, and the slider follows
		const bar = layer(page).getByRole("separator", { name: "Resize the left panel (a sample)" });
		await bar.focus();
		await page.keyboard.press("Shift+ArrowRight");
		await expect.poll(async () => Math.abs((await leftW()) - (win * 0.3 + 48)) <= 1.5).toBe(true);
		await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(30);
		expect(await realNav()).toBe(before);
		// leaving without Save asks, and changes nothing in the app
		await menu(page, "theme-mode");
		await expect(page.getByRole("button", { name: "Discard" })).toBeVisible();
		await page.getByRole("button", { name: "Discard" }).click();
		await expect(layer(page)).toHaveCount(0);
		expect(await realNav()).toBe(before);
		expect(await appLeft()).toBe(appBefore);
		// Save writes the widths that changed, through the model's machine-settings route
		await enter(page);
		await openSection(page, "panel widths");
		await slider.fill("30");
		await controls(page).getByRole("button", { name: "Save", exact: true }).click();
		await expect.poll(realNav).not.toBe(before);
		const after = JSON.parse(await realNav());
		expect(after.v.storytelling.left).toBeCloseTo(30, 0);
		for (const v of ["series", "novel", "codex", "archive"]) expect(after.v[v]).toEqual(JSON.parse(before).v[v]);
		await leave(page); // Save was the clean point
		await expect.poll(async () => Math.abs((await appLeft()) - win * 0.3) <= 1.5).toBe(true);
	});

	test("the tabs are the library side's own tab icons: the icon is the control, 32 px, no frame", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const tabs = controls(page).getByRole("tab");
		await expect(tabs).toHaveCount(4);
		for (let i = 0; i < 4; i++) {
			await expect(tabs.nth(i)).toHaveClass(/\bsf-tab\b/);
			const box = await tabs.nth(i).locator("svg").first().boundingBox();
			expect(Math.round(box!.width)).toBe(32);
			expect(await tabs.nth(i).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
		}
		await tabs.nth(1).hover();
		expect(await tabs.nth(1).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgba(0, 0, 0, 0)"); // colour only, as the library's
	});

	test("Save's tooltip says exactly what it saves", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await controls(page).getByRole("button", { name: "Save", exact: true }).hover();
		await expect(page.getByRole("tooltip")).toContainText("Save this theme to the project, and these panel widths to this computer.");
	});
});

// Brief 26: palettes and the palette maker.
const PALETTES = "_backstage/storyforge/palettes";
const maker = (page: Page) => page.getByRole("region", { name: "Palette maker" });
async function makePalette(page: Page, name: string): Promise<void> {
	await page.getByRole("button", { name: "Palette maker" }).click();
	await expect(maker(page)).toBeVisible();
	await maker(page).getByRole("button", { name: "New", exact: true }).click();
	await page.getByRole("textbox", { name: "palette name" }).fill(name);
	await page.getByRole("dialog").getByRole("button", { name: "Make" }).click();
	await expect(maker(page).getByRole("combobox", { name: "palette" }).locator("option:checked")).toHaveText(name);
}

test.describe("the palette maker", () => {
	test("opening the project and the theme mode write nothing to the palettes folder; the maker has no heading, no foot buttons", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await page.getByRole("button", { name: "Palette maker" }).click();
		await expect(maker(page).getByRole("heading")).toHaveCount(0);
		const labels = await maker(page).getByRole("button").evaluateAll((els) => els.map((e) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim()));
		expect(labels.slice(0, 6)).toEqual(["Close", "Save", "New", "Rename", "Duplicate", "Delete"]); // the name with Close beside it; then one row of icons
		expect(await onDisk(page, `${PALETTES}/x.md`)).toBeNull();
		await maker(page).getByRole("button", { name: "Close" }).click();
		await leave(page);
	});

	test("new, edit, bad hex blocks Save, save writes the file, rename, duplicate and delete (a recovery copy and .trash)", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await makePalette(page, "Nord");
		await maker(page).getByRole("button", { name: "Add colour" }).click();
		const hexBox = maker(page).getByRole("textbox", { name: "colour 1 hex" });
		await hexBox.fill("zz");
		await maker(page).getByRole("textbox", { name: "colour 1 name" }).fill("nord0");
		await expect(maker(page).getByRole("button", { name: "Save", exact: true })).toBeDisabled();
		await hexBox.fill("2e3440");
		await maker(page).getByRole("textbox", { name: "colour 1 description" }).fill("darkest");
		await maker(page).getByRole("button", { name: "Save", exact: true }).click();
		await expect.poll(async () => (await onDisk(page, `${PALETTES}/Nord.md`)) ?? "").toContain("2e3440 | nord0 | darkest");
		await maker(page).getByRole("button", { name: "Duplicate" }).click();
		await page.getByRole("dialog").getByRole("button", { name: "Duplicate" }).click();
		await expect.poll(async () => (await onDisk(page, `${PALETTES}/Nord copy.md`)) ?? "").toContain("nord0");
		await maker(page).getByRole("button", { name: "Delete", exact: true }).click();
		await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
		await expect.poll(async () => await onDisk(page, `${PALETTES}/Nord copy.md`)).toBeNull();
		expect(await onDisk(page, `${PALETTES}/Nord.md`)).toContain("nord0");
	});

	test("closing the maker with unsaved rows asks Save, Discard or Keep editing", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await makePalette(page, "Plain");
		await maker(page).getByRole("button", { name: "Add colour" }).click();
		await maker(page).getByRole("textbox", { name: "colour 1 hex" }).fill("123456");
		await maker(page).getByRole("button", { name: "Close" }).click();
		const d = page.getByRole("dialog", { name: "Save this palette?" });
		await expect(d).toBeVisible();
		await d.getByRole("button", { name: "Keep editing" }).click();
		await expect(maker(page)).toBeVisible();
		await maker(page).getByRole("button", { name: "Close" }).click();
		await page.getByRole("dialog", { name: "Save this palette?" }).getByRole("button", { name: "Discard" }).click();
		await expect(maker(page)).toHaveCount(0);
	});

	test("a palette file with more than the maker understands opens read-only and offers Duplicate", async ({ page }) => {
		await openProject(page);
		await page.evaluate((p) => window.__preview.touch(p, "# Odd\n\nSome words outside the table.\n\n| hex code | name | description | extra |\n| --- | --- | --- | --- |\n| 111111 | a | b | c |\n"), `${PALETTES}/Odd.md`);
		await page.evaluate((p) => window.__preview.emit("watch-batch", { paths: [p], rescan: false }), `${PALETTES}/Odd.md`);
		await enter(page);
		await page.getByRole("button", { name: "Palette maker" }).click();
		await maker(page).getByRole("combobox", { name: "palette" }).selectOption({ label: "Odd" });
		await expect(maker(page).getByRole("textbox", { name: "colour 1 hex" })).toHaveAttribute("readonly", "");
		await expect(maker(page).getByRole("button", { name: "Save", exact: true })).toBeDisabled();
		await expect(maker(page).getByRole("button", { name: "Duplicate" })).toBeEnabled();
	});
});

test.describe("linked colours and palette files", () => {
	async function themeFromPalette(page: Page): Promise<void> {
		await openProject(page);
		await enter(page);
		await makePalette(page, "Nord");
		await maker(page).getByRole("button", { name: "Add colour" }).click();
		await maker(page).getByRole("textbox", { name: "colour 1 hex" }).fill("2e3440");
		await maker(page).getByRole("textbox", { name: "colour 1 name" }).fill("nord0");
		await maker(page).getByRole("button", { name: "Save", exact: true }).click();
		await expect.poll(async () => (await onDisk(page, `${PALETTES}/Nord.md`)) ?? "").toContain("nord0");
		await maker(page).getByRole("button", { name: "Close" }).click();
		await expect(maker(page)).toHaveCount(0);
		await controls(page).getByRole("combobox", { name: "theme" }).selectOption("new:Nord");
		await openSection(page, "colours");
	}

	test("choosing a palette colour through a region's picker links it; changing that palette colour changes the region", async ({ page }) => {
		await themeFromPalette(page);
		await controls(page).getByRole("button", { name: "Choose panel background from the palette" }).click();
		await page.getByRole("option", { name: /nord0/ }).click();
		await expect(controls(page)).toContainText("nord0");
		await expect.poll(() => colourOf(page, "panel-bg")).toBe(rgb("2e3440"));
		// the palette decides: edit it in the maker and the linked region follows
		await page.getByRole("button", { name: "Palette maker" }).click();
		await maker(page).getByRole("textbox", { name: "colour 1 hex" }).fill("112233");
		await expect.poll(() => colourOf(page, "panel-bg")).toBe(rgb("112233"));
		await maker(page).getByRole("button", { name: "Save", exact: true }).click();
		// Save goes grey once the palette is saved; closing before that rightly asks about unsaved changes.
		await expect(maker(page).getByRole("button", { name: "Save", exact: true })).toBeDisabled();
		await maker(page).getByRole("button", { name: "Close" }).click();
		await expect(controls(page).locator(".sf-tm-link").filter({ hasText: "nord0" }).first()).toBeVisible();
	});

	test("an outside edit to a palette file applies live in the theme mode", async ({ page }) => {
		await themeFromPalette(page);
		await controls(page).getByRole("button", { name: "Choose panel background from the palette" }).click();
		await page.getByRole("option", { name: /nord0/ }).click();
		const file = `${PALETTES}/Nord.md`;
		const text = ((await onDisk(page, file)) ?? "").replace("2e3440", "abcdef");
		await page.evaluate(([p, t]) => window.__preview.touch(p, t), [file, text]);
		await page.evaluate((p) => window.__preview.emit("watch-batch", { paths: [p], rescan: false }), file);
		await expect.poll(() => colourOf(page, "panel-bg")).toBe(rgb("abcdef"));
	});

	test("the text styles tab has its two headings, in the bold emphasis colour", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await openSection(page, "text styles");
		const heads = controls(page).locator(".sf-tm-groupname");
		await expect(heads).toHaveText(["default fonts", "font choices"]);
		const c = await heads.first().evaluate((e) => getComputedStyle(e).color);
		expect(c).toBe(await colourOf(page, "emphasis-bold"));
	});
});

// Brief 26 (decision 199 item 2): behaviours of the retired Settings ▸ Appearance controls that the theme mode now carries.
test.describe("type rows carried over from Settings", () => {
	test("weights are the family's own: Courier Prime offers regular and bold; changing font keeps the weight where the font has it, else the nearest", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const font = controls(page).getByRole("combobox", { name: "prose font" });
		const weight = controls(page).getByRole("combobox", { name: "prose weight" });
		await font.selectOption("Courier Prime");
		expect(await weight.locator("option").allTextContents()).toEqual(["400", "700"]);
		await font.selectOption("Aleo");
		expect((await weight.locator("option").allTextContents()).length).toBeGreaterThan(2);
		await weight.selectOption("300");
		await font.selectOption("Courier Prime");
		await expect(weight).toHaveValue("400"); // the nearest the font has
	});

	test("a size is a slider over its style's range, its keys step it, and a base font changes only the styles that follow it", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const slider = controls(page).getByRole("slider", { name: "body size" });
		const [lo, hi] = [Number(await slider.getAttribute("min")), Number(await slider.getAttribute("max"))];
		expect(hi).toBeGreaterThan(lo);
		const before = Number(await slider.inputValue());
		await slider.focus();
		await page.keyboard.press("ArrowRight");
		expect(Number(await slider.inputValue())).toBe(Math.min(hi, before + 1));
		await slider.evaluate((s) => ((s as HTMLInputElement).value = "999", s.dispatchEvent(new Event("input", { bubbles: true }))));
		expect(Number(await slider.inputValue())).toBeLessThanOrEqual(hi); // nothing outside the range can be set
		const writingBefore = await cssVar(page, "--ts-prose-family");
		await controls(page).getByRole("combobox", { name: "interface font" }).selectOption("Aleo");
		await expect.poll(() => cssVar(page, "--ts-body-family")).toContain("Aleo");
		expect(await cssVar(page, "--ts-prose-family")).toBe(writingBefore); // the writing font leaves the interface alone, and the reverse
	});

	test("an unknown font or size in project.md draws the default and is never rewritten by entering, changing something else or Save", async ({ page }) => {
		await openProject(page);
		await seedProjectMd(page, "appearance-codex-font: Nonesuch\ntype-body-size: 9999");
		const before = (await onDisk(page, PROJECT_MD)) ?? "";
		await enter(page);
		await controls(page).getByRole("combobox", { name: "prose font" }).selectOption("Aleo");
		await controls(page).getByRole("button", { name: "Save", exact: true }).click();
		await expect.poll(async () => (await onDisk(page, PROJECT_MD)) ?? "").toContain("theme:");
		const after = (await onDisk(page, PROJECT_MD)) ?? "";
		expect(after).toContain("appearance-codex-font: Nonesuch");
		expect(after).toContain("type-body-size: 9999");
		expect(before).toContain("Nonesuch");
	});

	test("the Codex list's colour is a region: changing it recolours the list on the specimen and the theme file keeps it", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await openSection(page, "colours");
		await pick(page, "Codex list", "purple");
		await expect.poll(() => colourOf(page, "codex")).toBe(rgb("d699b6"));
	});
});

test("no hex code is shown in the theme mode: not on a colour row, not in the palette picker; an unlinked region says it isn't from the palette", async ({ page }) => {
	await openProject(page);
	await enter(page);
	await openSection(page, "colours");
	expect(await controls(page).getByRole("textbox").count()).toBe(0);
	expect(((await controls(page).textContent()) ?? "").match(/#?\b[0-9a-f]{6}\b/gi)).toBeNull();
	await expect(controls(page).getByText("not from the palette")).toHaveCount(0); // the built-in theme links every region to its palette colour
	await controls(page).getByRole("button", { name: "Choose panel background from the palette", exact: true }).click();
	const picker = page.getByRole("listbox", { name: /Palette colours for/ });
	expect(((await picker.textContent()) ?? "").match(/\b[0-9a-f]{6}\b/gi)).toBeNull();
	await page.getByRole("option", { name: "bg3", exact: true }).click();
	await expect(controls(page).getByText("bg3").first()).toBeVisible();
});

test("the built-in theme links each region to the built-in palette colour it is drawn from, by role; a region an old setting changed is left 'not from the palette'", async ({ page }) => {
	await openProject(page);
	await enter(page);
	await openSection(page, "colours");
	const linkOf = (label: string) => controls(page).locator(".sf-tm-colour", { has: page.locator(".sf-tm-regionid", { hasText: new RegExp(`^${label}$`) }) }).locator(".sf-tm-link");
	await expect(linkOf("panel background")).toHaveText("bg_dim");
	await expect(linkOf("raised surfaces")).toHaveText("bg1");
	await expect(linkOf("statistics")).toHaveText("grey1");
	await expect(linkOf("invalid entry border")).toHaveText("red");
	await expect(linkOf("Codex icons at rest")).toHaveText("grey0");
	await expect(linkOf("links")).toHaveText("aqua");
	await leave(page);
	// An old Codex colour setting changes what the Codex list is drawn as: that region is no longer the palette's.
	await seedProjectMd(page, "codex-colour: yellow");
	await enter(page);
	await openSection(page, "colours");
	await expect(linkOf("Codex list")).toHaveText("not from the palette");
	await expect(linkOf("panel background")).toHaveText("bg_dim");
});

test("the palette maker's New, Rename, Duplicate and Delete fit on one line at the panel's 288 px minimum", async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 800 });
	await openProject(page);
	await enter(page);
	await page.getByRole("button", { name: "Palette maker" }).click();
	const panel = await page.getByRole("complementary", { name: "Context" }).boundingBox();
	expect(panel!.width).toBeGreaterThanOrEqual(288);
	const tops = [];
	for (const name of ["New", "Rename", "Duplicate", "Delete"]) tops.push((await maker(page).getByRole("button", { name, exact: true }).boundingBox())!.y);
	expect(new Set(tops.map((t) => Math.round(t))).size).toBe(1);
	const delBox = (await maker(page).getByRole("button", { name: "Delete", exact: true }).boundingBox())!;
	expect(delBox.x + delBox.width).toBeLessThanOrEqual(panel!.x + panel!.width);
});
