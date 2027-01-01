import { expect, test, type Locator, type Page } from "@playwright/test";
import { flipFace, openPreview, openSettingsDialog, shot } from "./helpers";

// Brief 31: every menu has one look (the family guide's 4.3 and 9.5.1), the icons are drawn plain in the current colour, and notifications have a face of their own.

async function openProject(page: Page, settings = ""): Promise<void> {
	await openPreview(page);
	if (settings) {
		await page.evaluate((s) => window.__preview.touch("_backstage/storyforge/project.md", `---\nformat-version: 1\n${s}---\n`), settings);
		await page.reload();
		await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
	}
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
const rgb = (hex: string): string => `rgb(${[0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
const PANEL = rgb("2b2e33"), PARCHMENT = rgb("bcaa8d"), BLUE = rgb("29496f"), AMBER = rgb("dac597");

async function hasTheLook(page: Page, menu: Locator, row: Locator, what: string): Promise<void> {
	await expect(menu, what).toBeVisible();
	const box = await menu.evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, radius: c.borderRadius, border: c.borderTopWidth, shadow: c.boxShadow }; });
	expect(box, what).toEqual({ bg: PANEL, radius: "8px", border: "0px", shadow: "rgba(0, 0, 0, 0.4) 0px 4px 12px 0px" });
	await page.mouse.move(2, 2);
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
	const look = () => row.evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, fg: c.color }; });
	expect(await look(), `${what}: a row at rest`).toEqual({ bg: "rgba(0, 0, 0, 0)", fg: PARCHMENT });
	await row.hover();
	expect(await look(), `${what}: the row under the pointer`).toEqual({ bg: BLUE, fg: AMBER });
}
const menu = (page: Page) => page.locator(".sf-menu").first();
const second = (page: Page) => menu(page).locator(".sf-menu-item:not([aria-disabled])").nth(1);

test.describe("every menu has the one look", () => {
	test("the text's own menus, the Codex list's, a chapter's, a novel's, a cover's and the Navigate menu", async ({ page }) => {
		await openProject(page);
		await page.locator(".sf-slot--centre .cm-content").click({ button: "right", position: { x: 60, y: 60 } });
		await hasTheLook(page, menu(page), second(page), "the chapter's text");
		await shot(page, "menu-text");
		await page.keyboard.press("Escape");
		await page.mouse.click(700, 5);
		await page.locator(".sf-codex-file", { hasText: "Jane" }).first().click({ button: "right" });
		await hasTheLook(page, menu(page), second(page), "a Codex entry in the list");
		await expect(menu(page)).toContainText("Set Type…");
		await expect(menu(page)).toContainText("Convert to Folder");
		await shot(page, "menu-codex");
		await page.mouse.click(700, 5);
		await page.getByRole("button", { name: "Navigate" }).click();
		const nav = page.getByRole("menu", { name: "Navigate" });
		await hasTheLook(page, nav, nav.getByRole("menuitem", { name: "Codex", exact: true }), "the Navigate menu");
		await shot(page, "menu-navigate");
		await page.mouse.click(700, 5);
		await flipFace(page);
		await page.getByRole("tab", { name: "novel" }).click();
		await page.locator(".sf-forge-pane .sf-row").first().click({ button: "right" });
		await hasTheLook(page, menu(page), second(page), "a chapter in the library");
		await expect(menu(page).locator(".sf-menu-gap")).toHaveCount(1); // a gap between its groups, no line
		await shot(page, "menu-chapter");
		await page.mouse.click(700, 5);
		await page.getByRole("tab", { name: "series" }).click();
		await page.locator(".sf-forge-pane .sf-row").first().click({ button: "right" });
		await hasTheLook(page, menu(page), menu(page).locator(".sf-menu-item").first(), "a novel in the library");
	});

	test("a project card's menu, on the start screen", async ({ page }) => {
		await openPreview(page);
		await page.locator("[data-recent='0']").click({ button: "right" });
		await hasTheLook(page, menu(page), menu(page).locator(".sf-menu-item").first(), "a project card");
	});

	test("Link to Codex Entry is in the menu for selected text, and not in the one for just the caret", async ({ page }) => {
		await openProject(page);
		const text = page.locator(".sf-slot--centre .cm-content");
		await text.click({ button: "right", position: { x: 60, y: 60 } });
		await expect(menu(page)).toContainText("Special Characters");
		await expect(menu(page)).not.toContainText("Link to Codex Entry");
		await page.keyboard.press("Escape");
		await text.click();
		await page.keyboard.press("Home");
		for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
		await page.keyboard.press("Shift+F10");
		await expect(menu(page)).toContainText("Link to Codex Entry…");
	});
});

test.describe("the icons are plain and take the colour round them", () => {
	test("no navigation icon has a box or a colour of its own, at rest, under the pointer or on a blue row", async ({ page }) => {
		await openProject(page);
		await flipFace(page);
		const tabs = page.locator(".sf-rail .sf-tab");
		await expect(tabs).toHaveCount(5);
		for (let i = 0; i < 5; i++) {
			const own = await tabs.nth(i).locator("svg").evaluate((e) => {
				const svg = e as unknown as SVGElement;
				const paints = [svg, ...svg.querySelectorAll("*")].flatMap((x) => [x.getAttribute("fill"), x.getAttribute("stroke")]).filter((v) => v !== null);
				const r = svg.getBoundingClientRect();
				return { paints: [...new Set(paints)].sort(), masks: svg.querySelectorAll("mask, rect").length, w: r.width, h: r.height, hit: svg.parentElement!.getBoundingClientRect().width };
			});
			expect(own.paints.every((v) => v === "none" || v === "currentColor")).toBe(true);
			expect(own).toMatchObject({ masks: 0, w: 28, h: 28, hit: 38 });
		}
		await shot(page, "icons-library-tabs");
		await page.getByRole("button", { name: "Navigate" }).click();
		const row = page.getByRole("menuitem", { name: "Storytelling", exact: true });
		await row.hover();
		const paint = (l: Locator, p: "fill" | "stroke") => l.evaluate((e, k) => getComputedStyle(e)[k as "fill"], p);
		expect(await paint(row.locator("svg path").first(), "fill")).toBe(AMBER); // MingCute's quill, whose file has a fixed near-black
		expect((await row.locator("svg").boundingBox())!.width).toBe(24);
		const series = page.getByRole("menuitem", { name: "Series", exact: true });
		expect(await paint(series.locator("svg path").first(), "fill")).toBe(PARCHMENT);
	});

	test("the add icon is the hollow circle plus, except for a new Codex note, which has Kenny's square plus", async ({ page }) => {
		await openProject(page);
		const CIRCLE = /^M3 12C3 16\.97/;
		const d = (l: Locator) => l.locator("svg path").first().getAttribute("d");
		expect(await d(page.getByRole("button", { name: "New note" }))).toMatch(/^M12\.5 21h-7\.5/);
		await page.getByRole("button", { name: "Chapters" }).click();
		expect(await d(page.getByRole("button", { name: "Add the next chapter" }))).toMatch(CIRCLE);
		await page.keyboard.press("Escape");
		await flipFace(page);
		await page.getByRole("tab", { name: "novel" }).click();
		expect(await d(page.locator(".sf-zone-add").first())).toMatch(CIRCLE);
	});

	test("Settings' sections and Fonts each have their icon", async ({ page }) => {
		await openProject(page);
		await openSettingsDialog(page);
		expect(await page.locator(".sf-settings-tab svg").evaluateAll((all) => all.map((e) => (e as SVGElement).dataset.icon))).toEqual(["settings", "keyboard", "clipboard", "backup", "fonts"]);
		await shot(page, "icons-settings");
	});
});

test.describe("notifications have their own face", () => {
	test("Atkinson at 15px and normal weight, words and buttons, whatever the interface font is", async ({ page }) => {
		await openProject(page, "appearance-interface-font: Courier Prime\nappearance-hint-size: 11\n");
		await page.evaluate(() => (window.__app as unknown as { notices: { notify(n: object): void } }).notices.notify({ kind: "warning", text: "A notice.", sticky: true, actions: [{ label: "Reveal", onClick: () => undefined }] }));
		const notice = page.locator(".sf-notice").last();
		for (const part of [notice.locator(".sf-notice-text"), notice.getByRole("button", { name: "Reveal" }), notice.getByRole("button", { name: "Dismiss" })]) {
			const c = await part.evaluate((e) => { const s = getComputedStyle(e); return { family: s.fontFamily.split(",")[0].replace(/"/g, ""), size: s.fontSize, weight: s.fontWeight }; });
			expect(c).toEqual({ family: "Atkinson Hyperlegible Next", size: "15px", weight: "400" });
		}
		await shot(page, "notice-atkinson");
	});

	test("Atkinson is in no font list, and a project that stored it draws the defaults and keeps its file as it was", async ({ page }) => {
		const stored = "appearance-interface-font: Atkinson Hyperlegible Next\nappearance-codex-font: Atkinson Hyperlegible Next\n";
		await openProject(page, stored);
		expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?SN Pro\b/);
		expect(await page.getByRole("tree", { name: "Codex" }).evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/^"?Sofia Sans Semi Condensed\b/);
		await openSettingsDialog(page);
		await page.getByRole("dialog").getByRole("button", { name: "fonts", exact: true }).click();
		await expect(page.getByLabel("Interface Font", { exact: true })).toBeVisible();
		expect((await page.locator("select option").allTextContents()).filter((t) => /Atkinson/i.test(t))).toEqual([]);
		expect(await page.evaluate(() => window.__preview.read("_backstage/storyforge/project.md"))).toBe(`---\nformat-version: 1\n${stored}---\n`);
	});

	test("the interface draws no ligatures: -> stays two characters", async ({ page }) => {
		await openProject(page);
		expect(await page.evaluate(() => getComputedStyle(document.body).fontVariantLigatures)).toBe("none");
		expect(await page.getByRole("button", { name: "Navigate" }).evaluate((e) => getComputedStyle(e).fontVariantLigatures)).toBe("none");
	});
});
