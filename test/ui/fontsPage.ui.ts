import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import * as path from "node:path";
import { openPreview, openSettingsDialog, seedProjectMd, shot } from "./helpers";

// The Fonts page (Kenny, 1 January 2027): what remains of the theme mode. Nothing in the project changes except what Save writes.

const PROJECT_MD = "_backstage/storyforge/project.md";
const onDisk = (page: Page) => page.evaluate((p) => window.__preview.read(p).catch(() => ""), PROJECT_MD);
const layer = (page: Page) => page.locator("[data-page='fonts']");
const card = (page: Page) => page.getByRole("region", { name: "Fonts", exact: true });
const menu = (page: Page, id: string) => page.evaluate((i) => window.__preview.emit("menu", i), id);
const lastState = (page: Page) => page.evaluate(() => window.__preview.menuStates[window.__preview.menuStates.length - 1]);
const familyOf = (page: Page, selector: string) => page.locator(selector).first().evaluate((e) => getComputedStyle(e).fontFamily.split(",")[0].replace(/"/g, ""));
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
async function openProject(page: Page, seed = ""): Promise<void> {
	await openPreview(page);
	if (seed) await seedProjectMd(page, seed);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
async function enter(page: Page): Promise<void> {
	await openSettingsDialog(page);
	await page.getByRole("dialog").getByRole("button", { name: "fonts", exact: true }).click();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(card(page)).toBeVisible();
}
async function pick(page: Page, label: string, colour: string): Promise<void> {
	await card(page).getByRole("button", { name: new RegExp(`^${label} Colour:`) }).click();
	await page.getByRole("option", { name: colour, exact: true }).click();
}
const LEFT = ".sf-stage:not([hidden]) .sf-left";

test.describe("the default fonts", () => {
	test("SN Pro everywhere, except the storytelling side's left sidebar: Sofia Sans, with the Codex list semi-condensed on both sides", async ({ page }) => {
		await openProject(page);
		expect(await familyOf(page, "body")).toBe("SN Pro");
		expect(await familyOf(page, ".sf-slot--centre .cm-content")).toBe("SN Pro");
		// Every piece of text drawn in the sidebar, whatever it is: the Codex list is the only exception.
		const drawn = await page.locator(`${LEFT} > .sf-left-body`).evaluate((host) => {
			const out: Record<string, string[]> = { codex: [], rest: [] };
			const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
			for (let n = walk.nextNode(); n; n = walk.nextNode()) {
				const e = n.parentElement!;
				if (!n.textContent!.trim() || e.closest(".sf-visually-hidden")) continue;
				(e.closest("[role='tree']") ? out.codex : out.rest).push(getComputedStyle(e).fontFamily.split(",")[0].replace(/"/g, ""));
			}
			return { codex: [...new Set(out.codex)], rest: [...new Set(out.rest)] };
		});
		expect(drawn).toEqual({ codex: ["Sofia Sans Semi Condensed"], rest: ["Sofia Sans"] });
		await shot(page, "fonts-storytelling");
		// The Navigate menu belongs to every side, so it stays in the interface font.
		await page.getByRole("button", { name: "Navigate" }).click();
		expect(await familyOf(page, ".sf-navmenu-row")).toBe("SN Pro");
		await page.keyboard.press("Escape");
		await page.evaluate(() => window.__preview.emit("menu", "flip-face"));
		await page.getByRole("tab", { name: "codex" }).click();
		expect(await page.getByRole("tree", { name: "Codex" }).evaluate((e) => getComputedStyle(e).fontFamily)).toContain("Sofia Sans Semi Condensed");
		await shot(page, "fonts-codex-page");
	});

	test("the stats are blue-an00", async ({ page }) => {
		await openProject(page);
		for (const sel of [".sf-stats", ".sf-stats-chart", ".sf-stats-count", ".sf-stats-value"]) expect(await page.locator(sel).first().evaluate((e) => getComputedStyle(e).color), sel).toBe("rgb(130, 159, 196)");
	});

	test("a project's old theme, palette and colour keys change nothing, and stay in its file", async ({ page }) => {
		const probe = (p: Page) => Promise.all(["panel-bg", "codex", "data-fill", "selection", "placed", "data-frame", "text"].map((x) => colourOf(p, x)));
		await openProject(page);
		const plain = await probe(page);
		const old = "theme: themes/Mine.md\ncodex-colour: purple\ndata-colour: orange\nselection-colour: green\nplaced-colour: blue\nrail-colour: bg4\n";
		await openProject(page, old);
		expect(await probe(page)).toEqual(plain);
		await expect(page.locator(".sf-notice")).toHaveCount(0);
		expect(await onDisk(page)).toContain(old);
	});
});

test.describe("the Fonts page", () => {
	test("opens from Settings: one list, with no title, tabs or switches, and every control has its name; Save and Close, Close and Reset are at the top, Reset outermost", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await expect(layer(page).locator(".sf-slot--centre .sf-table")).toBeVisible();
		await shot(page, "fonts-page");
		expect(await card(page).getByRole("heading").allInnerTexts()).toEqual(["Chapter", "Left Sidebar", "Interface Text", "Formatting Colours"]);
		await expect(layer(page).getByRole("tab")).toHaveCount(0);
		await expect(layer(page).locator(".sf-context-row button")).toHaveCount(0);
		await expect(layer(page).getByRole("separator")).toHaveCount(0);
		for (const name of ["Stats and Other Text Font", "Prose Font", "Prose Weight", "Body Bold Weight", "Codex List Font"]) await expect(card(page).getByRole("combobox", { name, exact: true }), name).toBeVisible();
		expect((await page.locator(".sf-fp-body option").allTextContents()).filter((t) => /Atkinson/i.test(t))).toEqual([]);
		const box = await card(page).locator(".sf-fp-body").evaluate((e) => e.scrollWidth - e.clientWidth);
		expect(box).toBeLessThanOrEqual(0);
		const tops = await card(page).locator(".sf-fp-top button").evaluateAll((all) => all.map((b) => [b.getAttribute("aria-label"), Math.round(b.getBoundingClientRect().x)] as const));
		expect(tops.map((b) => b[0])).toEqual(["Save and Close", "Close", "Reset to Defaults"]);
		expect([...tops].sort((a, b) => a[1] - b[1])).toEqual(tops);
		expect(await page.locator(".sf-fp-body option").evaluateAll((all) => all.filter((o) => (o as HTMLOptionElement).value === "base").length)).toBe(0); // no font follows another
		await card(page).getByRole("button", { name: /^Table Headings Colour:/ }).scrollIntoViewIfNeeded();
		await shot(page, "fonts-page-colours");
	});

	test("trying things and discarding leaves the project byte for byte as it was, the window as it looked, and starts no writing session", async ({ page }) => {
		await openProject(page);
		const dir = (await page.evaluate(() => window.__preview.root()))!;
		const before = folderState(dir);
		const style = await page.evaluate(() => document.documentElement.getAttribute("style"));
		await enter(page);
		await card(page).getByRole("combobox", { name: "Prose Font" }).selectOption("Aleo");
		expect(await familyOf(page, "[data-page='fonts'] .sf-slot--centre .cm-content")).toBe("Aleo");
		await pick(page, "Links", "flash-b01");
		await pick(page, "Table Headings", "flash-d01");
		expect(await layer(page).locator(".sf-table th").first().evaluate((e) => getComputedStyle(e).color)).toBe("rgb(208, 157, 207)");
		expect(await colourOf(page, "link")).toBe("rgb(135, 192, 166)");
		await layer(page).locator(".sf-slot--centre .cm-content").click();
		await page.keyboard.type("zz");
		await layer(page).getByRole("button", { name: "New note" }).click();
		await page.keyboard.press("Escape");
		await card(page).getByRole("button", { name: "Close", exact: true }).click();
		await expect(page.getByRole("dialog", { name: "Leave the Fonts Page?" })).toBeVisible();
		await page.getByRole("button", { name: "Discard" }).click();
		await expect(layer(page)).toHaveCount(0);
		await page.waitForTimeout(800);
		expect(folderState(dir)).toEqual(before);
		expect(await page.evaluate(() => document.documentElement.getAttribute("style"))).toBe(style);
		expect(await page.evaluate(() => window.__app?.running?.sessions?.live() ?? null)).toBeNull();
	});

	test("Save and Close writes only what changed, closes without asking, and the app then draws it", async ({ page }) => {
		await openProject(page, "x-future-key: kept\n");
		await enter(page);
		await card(page).getByRole("combobox", { name: "Stats and Other Text Font" }).selectOption("Aleo");
		await card(page).getByRole("slider", { name: "Prose Size" }).evaluate((s) => ((s as HTMLInputElement).value = "24", s.dispatchEvent(new Event("input", { bubbles: true }))));
		await pick(page, "Bold", "flash-c01");
		await card(page).getByRole("button", { name: "Save and Close", exact: true }).click();
		await expect(page.locator(".sf-notice", { hasText: "Saved your fonts" })).toBeVisible();
		const keys = [...(await onDisk(page)).matchAll(/^([a-z0-9-]+):/gm)].map((m) => m[1]);
		expect(keys.filter((k) => !["format-version", "auto-focus", "layout"].includes(k)).sort()).toEqual(["appearance-prose-size", "appearance-sidebar-font", "bold-colour", "x-future-key"]);
		expect(await onDisk(page)).toContain("bold-colour: flash-c01");
		await expect(layer(page)).toHaveCount(0);
		expect(await familyOf(page, `${LEFT} .sf-stats`)).toBe("Aleo");
		expect(await familyOf(page, `${LEFT} [role='tree']`)).toBe("Sofia Sans Semi Condensed"); // each is set on its own
		expect(await familyOf(page, `${LEFT} .sf-nav-series`)).toBe("Sofia Sans");
		expect(await colourOf(page, "emphasis-bold")).toBe("rgb(168, 166, 250)");
	});

	test("Reset to Defaults puts back every stored font and formatting colour, and waits for Save", async ({ page }) => {
		const stored = "appearance-codex-font: SN Pro\nappearance-novel-font: Aleo\nappearance-title-font: Fraunces\nbold-colour: aqua\n";
		await openProject(page, stored);
		expect(await colourOf(page, "emphasis-bold")).toBe("rgb(135, 192, 166)"); // an older build's word still draws
		await enter(page);
		await expect(card(page).getByRole("combobox", { name: "Codex List Font" })).toHaveValue("SN Pro");
		await card(page).getByRole("button", { name: "Reset to Defaults" }).click();
		await expect(card(page).getByRole("combobox", { name: "Codex List Font" })).toHaveValue("Sofia Sans Semi Condensed");
		await expect(card(page).getByRole("button", { name: "Bold Colour: flash-a01", exact: true })).toBeVisible();
		expect(await onDisk(page)).toContain(stored);
		await card(page).getByRole("button", { name: "Save and Close", exact: true }).click();
		await expect.poll(() => onDisk(page)).toContain("bold-colour: flash-a01");
		const text = await onDisk(page);
		for (const line of ["appearance-codex-font: Sofia Sans Semi Condensed", "appearance-novel-font: Sofia Sans", "appearance-title-font: base"]) expect(text).toContain(line);
	});

	test("the colour list holds Temper's colours without the notifications', and the keyboard works it", async ({ page }) => {
		await openProject(page);
		await enter(page);
		const button = card(page).getByRole("button", { name: /^Italic Colour:/ });
		await button.focus();
		await page.keyboard.press("Enter");
		const options = page.locator(".sf-fp-pick");
		await expect(options).toHaveCount(29);
		expect((await options.allInnerTexts()).filter((t) => t.startsWith("notification"))).toEqual([]);
		await expect(page.getByRole("option", { name: "flash-a01", exact: true })).toBeFocused();
		await shot(page, "fonts-page-picker");
		await page.keyboard.press("ArrowDown");
		await page.keyboard.press("Enter");
		await expect(options).toHaveCount(0);
		await expect(button).toBeFocused();
		await expect(button).toHaveAccessibleName("Italic Colour: flash-a02");
		await page.keyboard.press("Enter");
		await page.keyboard.press("Escape");
		await expect(options).toHaveCount(0);
		await expect(button).toBeFocused();
	});

	test("it stays on the storytelling side, and the menus that act on the window underneath are off", async ({ page }) => {
		await openProject(page);
		await enter(page);
		for (const id of ["flip-face", "settings", "new-chapter", "toggle-lore"]) expect((await lastState(page))?.[id], id).toBe(false);
		await menu(page, "flip-face");
		await layer(page).locator(".sf-stats-chart").click(); // the sample has no history to open
		await expect(page.getByRole("dialog")).toHaveCount(0);
		await layer(page).getByRole("tree", { name: "Codex" }).getByRole("treeitem", { name: "Hereward", exact: true }).click();
		await expect(layer(page).locator(".sf-fp-notecard .cm-content")).toContainText("Ely");
		await shot(page, "fonts-page-note");
		await menu(page, "find");
		await expect(layer(page).locator(".cm-search, .sf-find").first()).toBeVisible();
		await card(page).getByRole("button", { name: "Close", exact: true }).click();
		await expect(layer(page)).toHaveCount(0);
		await expect(page.locator(".sf-left")).toHaveAttribute("data-face", "storytelling");
		await expect.poll(async () => (await lastState(page))?.["settings"]).toBe(true);
	});

	test("Save is off in a read-only project", async ({ page }) => {
		await openPreview(page);
		await page.evaluate((p) => window.__preview.touch(p, "---\nformat-version: 99\n---\n"), PROJECT_MD);
		await page.reload();
		await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
		await page.locator("[data-recent='0']").click();
		await page.waitForFunction(() => !!window.__app?.editors);
		await enter(page);
		await expect(card(page).getByRole("button", { name: "Save and Close", exact: true })).toBeDisabled();
	});
});

test("no page has a special characters button: both sides, every library tab, editing and the Fonts page", async ({ page }) => {
	await openProject(page);
	const none = async (where: string) => {
		await expect(page.locator(".sf-chars-button, .sf-context-row button"), where).toHaveCount(0);
		await expect(page.getByRole("button", { name: /special characters/i }), where).toHaveCount(0);
	};
	await none("storytelling");
	await page.getByRole("button", { name: "Navigate" }).click();
	await page.getByRole("menuitem", { name: "Editing", exact: true }).click();
	await none("editing");
	await menu(page, "flip-face");
	for (const name of ["archive", "codex", "series", "novel"]) {
		await page.getByRole("tab", { name, exact: true }).click();
		await none(name);
	}
	await enter(page);
	await none("fonts");
});
