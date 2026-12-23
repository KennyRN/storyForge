import { expect, test, type Page } from "@playwright/test";
import { flipFace, openPreview, openSettingsDialog } from "./helpers";

// Look round five (1.10.0): General's sub-pages, Appearance's one-row-per-style layout, the rail's radius, no focus ring on the novel tab's writing fields, the Backups icon.

async function openProject(page: Page): Promise<void> {
	await openPreview(page);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
const dialog = (page: Page) => page.getByRole("dialog");
const sub = (page: Page, name: string) => dialog(page).locator(".sf-settings-subtabs").getByRole("tab", { name, exact: true });

test("Settings opens on General's first sub-page; General has general and sidebar widths; each starts at the top", async ({ page }) => {
	await page.setViewportSize({ width: 1100, height: 440 });
	await openProject(page);
	await openSettingsDialog(page);
	await expect(sub(page, "general")).toHaveAttribute("aria-selected", "true");
	await expect(dialog(page).getByLabel("Opens in")).toBeVisible();
	expect(await dialog(page).locator(".sf-settings-subtabs").getByRole("tab").allInnerTexts()).toEqual(["general", "sidebar widths"]);
	await sub(page, "sidebar widths").click();
	await expect(dialog(page).locator("section[aria-label='sidebar widths']")).toBeVisible();
	await dialog(page).locator(".sf-settings-page").evaluate((e) => (e.scrollTop = 50));
	await sub(page, "general").click();
	await expect(dialog(page).getByLabel("Series numbering")).toBeVisible();
	expect(await dialog(page).locator(".sf-settings-page").evaluate((e) => e.scrollTop)).toBe(0);
	// leaving General and coming back lands on its first sub-page again
	await dialog(page).getByRole("tab", { name: "backups", exact: true }).click();
	await dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name: "general", exact: true }).click();
	await expect(sub(page, "general")).toHaveAttribute("aria-selected", "true");
});

test("the rail has the bar's own corner radius, in the app and in the preview", async ({ page }) => {
	await openProject(page);
	await flipFace(page);
	await page.getByRole("tab", { name: "novel" }).click();
	const radii = await page.locator(".sf-bar--chapter").first().evaluate((b) => [getComputedStyle(b.querySelector(".sf-bar-fill")!).borderTopLeftRadius, getComputedStyle(b.querySelector(".sf-bar-frame")!).borderTopLeftRadius]);
	expect(radii[1]).toBe(radii[0]);
});

test("the novel tab's plot note, synopsis and read-only chapter text draw no focus ring; nor does the series description", async ({ page }) => {
	await openProject(page);
	await flipFace(page);
	await page.getByRole("tab", { name: "novel" }).click();
	const outline = (sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).outlineStyle);
	for (const [label, host, inner] of [
		["the synopsis", '[aria-label="Novel overview"] .sf-note-field', '[aria-label="Novel overview"] .sf-note-field .cm-content'],
		["the plot note", ".sf-ctx-plot .sf-note-field", ".sf-ctx-plot .sf-note-field .cm-content"],
		["the chapter's text", ".sf-chapter-text", ".sf-chapter-text .cm-content"],
	] as const) {
		await page.locator(inner).first().click();
		await expect(page.locator(host).first(), label).toBeVisible();
		expect(await outline(host), label).toBe("none");
	}
	await page.getByRole("tab", { name: "series" }).click();
	const desc = page.getByRole("region", { name: "Series overview" }).locator(".sf-note-field").first();
	await desc.locator(".cm-content").click();
	expect(await desc.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("none"); // no ring on any writing field now: the caret marks focus
});

test("Settings' left-hand list has Kenny's icons (Backups: the Back Up shield) before the text, in its row's colour, and the surface colour when selected", async ({ page }) => {
	await openProject(page);
	await openSettingsDialog(page);
	const tab = dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name: "backups", exact: true });
	await expect(tab.locator("svg")).toHaveCount(1);
	const icon = (await tab.locator("svg").boundingBox())!;
	const label = (await tab.locator(".sf-settings-tab-label").boundingBox())!;
	expect(icon.x + icon.width).toBeLessThanOrEqual(label.x + 1);
	const colour = (l: ReturnType<Page["locator"]>) => l.evaluate((e) => getComputedStyle(e).color);
	expect(await colour(tab.locator("svg"))).toBe(await colour(tab));
	await tab.click();
	const surface = await page.evaluate(() => { const i = document.createElement("i"); i.style.color = "var(--purpose-raised-bg)"; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; });
	expect(await colour(tab.locator("svg"))).toBe(surface);
	expect(await colour(tab)).toBe(surface);
	for (const name of ["general", "appearance", "writing", "sessions", "backups"]) await expect(dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name, exact: true }).locator("svg"), name).toHaveCount(1); // every entry has Kenny's icon
});

test("no page of Settings has a header inside it, and Writing has four sub-pages", async ({ page }) => {
	await openProject(page);
	await openSettingsDialog(page);
	const subs: Record<string, string[]> = { General: ["general", "sidebar widths"], Appearance: ["data and overviews"], Palettes: [], Writing: ["typing behaviours", "names", "shortcodes", "special characters"], Sessions: [], Backups: [] };
	for (const [top, list] of Object.entries(subs)) {
		await dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name: top.toLowerCase(), exact: true }).click();
		if (top === "Writing") expect(await dialog(page).locator(".sf-settings-subtabs").getByRole("tab").allInnerTexts()).toEqual(list);
		for (const s of list.length ? list : [""]) {
			if (s) await sub(page, s).click();
			await expect(dialog(page).locator(".sf-settings-page").getByRole("heading"), `${top} ${s}`).toHaveCount(0);
			await expect(dialog(page).locator(".sf-settings-page .sf-summary-title"), `${top} ${s}`).toHaveCount(0);
		}
	}
});

test.describe("the archive tab and the banner", () => {
	const token = (page: Page, v: string) => page.evaluate((n) => { const i = document.createElement("i"); i.style.color = `var(${n})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; }, v);

	test("the selected archived item is a block in the Codex colour; the list is on bg_dim, not a card; Unarchive is the sunrise icon", async ({ page }) => {
		await openProject(page);
		await flipFace(page);
		await page.getByRole("tab", { name: "archive" }).click();
		const list = page.locator(".sf-codex-body > .sf-forge-body");
		expect(await list.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgba(0, 0, 0, 0)"); // bg_dim shows through: no card
		const first = page.locator(".sf-archive-open").first();
		await first.click();
		await expect(first).toHaveClass(/is-active/);
		await expect(first).toHaveAttribute("aria-pressed", "true");
		expect(await first.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(await token(page, "--purpose-codex"));
		expect(await first.evaluate((e) => getComputedStyle(e).color)).toBe(await token(page, "--purpose-panel-bg"));
		await expect(page.locator(".sf-archive-open.is-active")).toHaveCount(1);
		const unarchive = page.getByRole("button", { name: /^Unarchive / }).first();
		await expect(unarchive.locator("svg path")).toHaveCount(8); // the sunrise's eight shapes
	});

	test("the archived banner is a warning: bg_yellow, the warning icon and its text, the kind's edge", async ({ page }) => {
		await openProject(page);
		await flipFace(page);
		await page.getByRole("tab", { name: "archive" }).click();
		await page.locator(".sf-archive-open").first().click();
		const banner = page.locator(".sf-slot--library:not([hidden]) .sf-editor-banner");
		await expect(banner).toBeVisible();
		await expect(banner).toHaveClass(/sf-editor-banner--warning/);
		await expect(banner).toContainText("Archived. Unarchive it to edit.");
		await expect(banner.getByRole("img", { name: "Warning" })).toBeVisible();
		expect(await banner.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(await token(page, "--purpose-notice-warning-fill"));
		expect(await banner.evaluate((e) => getComputedStyle(e).color)).toBe(await token(page, "--purpose-text"));
		expect(await banner.locator("svg").evaluate((e) => getComputedStyle(e).color)).toBe(await token(page, "--purpose-notice-warning-edge"));
	});
});

test.describe("the library's small changes (round five)", () => {
	const token = (page: Page, v: string) => page.evaluate((n) => { const i = document.createElement("i"); i.style.color = `var(${n})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; }, v);

	test("Unarchive is a hover icon: muted at rest; on hover a rounded square as tall as the row's highlight in the Codex colour with the panel's colour on the icon; still named", async ({ page }) => {
		await openProject(page);
		await flipFace(page);
		await page.getByRole("tab", { name: "archive" }).click();
		const row = page.locator(".sf-archive-row").first();
		const button = row.getByRole("button", { name: /^Unarchive / });
		await expect(button).toBeVisible();
		expect(await button.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color])).toEqual(["rgba(0, 0, 0, 0)", await token(page, "--purpose-text-muted")]);
		await button.hover();
		await expect.poll(() => button.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(await token(page, "--purpose-codex"));
		expect(await button.evaluate((e) => getComputedStyle(e).color)).toBe(await token(page, "--purpose-panel-bg"));
		const [b, o] = await Promise.all([button.boundingBox(), row.locator(".sf-archive-open").boundingBox()]);
		expect(Math.abs(b!.height - o!.height)).toBeLessThan(1.5);
		expect(Math.abs(b!.width - b!.height)).toBeLessThan(1.5); // a square
	});

	test("the unplaced novels have no chevron and fold from their header; the add icons are hover icons in the header's colour", async ({ page }) => {
		await openProject(page);
		await flipFace(page);
		await page.getByRole("tab", { name: "series" }).click();
		const header = page.getByRole("button", { name: "Unplaced Novels", exact: true });
		await expect(header).toHaveAttribute("aria-expanded", "true");
		await expect(header.locator("svg")).toHaveCount(0); // no chevron
		const add = page.getByRole("button", { name: "New novel" });
		expect(await add.evaluate((e) => getComputedStyle(e).color)).toBe(await token(page, "--purpose-codex-rest")); // the unselected tabs' colour (Tweaks 1 part 2, §3.5)
		await add.hover();
		await expect.poll(() => add.evaluate((e) => getComputedStyle(e).color)).toBe(await token(page, "--purpose-library-header"));
		await header.click();
		await expect(header).toHaveAttribute("aria-expanded", "false");
		await expect(page.getByRole("list", { name: "Unplaced novels" })).toHaveCount(0);
		// the chapters' header too
		await page.getByRole("tab", { name: "novel" }).click();
		const addChapter = page.getByRole("button", { name: "New chapter" });
		expect(await addChapter.evaluate((e) => getComputedStyle(e).color)).toBe(await token(page, "--purpose-codex-rest"));
	});

	test("the novel tab's synopsis has the read-only chapter text's padding, in px", async ({ page }) => {
		await openProject(page);
		await flipFace(page);
		await page.getByRole("tab", { name: "novel" }).click();
		const pad = (sel: string) => page.locator(sel).first().evaluate((e) => { const s = getComputedStyle(e); return [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft]; });
		const synopsis = await pad('[aria-label="Novel overview"] .sf-note-field .cm-content');
		expect(synopsis).toEqual(["16px", "16px", "24px", "16px"]);
		expect(synopsis).toEqual(await pad(".sf-chapter-text .cm-content"));
	});

	test("the no-cover icon is half the box's width, centred, cut out in the colour of what the box sits on, on a bg2 box", async ({ page }) => {
		await openPreview(page);
		const card = page.locator(".sf-project-card-image.is-empty").first();
		if (await card.count()) {
			const [box, svg] = await Promise.all([card.boundingBox(), card.getByRole("img", { name: "No cover" }).boundingBox()]);
			expect(Math.abs(svg!.width - box!.width / 2)).toBeLessThan(1.5);
			expect(Math.abs(svg!.x + svg!.width / 2 - (box!.x + box!.width / 2))).toBeLessThan(1.5);
			expect(await card.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(await token(page, "--purpose-cover-empty"));
			expect(await card.evaluate((e) => getComputedStyle(e).color)).toBe(await token(page, "--purpose-editor-bg")); // the card is bg0
		}
		// A series with no cover recorded: the no-cover icon (a recorded cover that can't be shown is the red box, Tweaks 1, §1.8).
		await page.evaluate(async () => {
			const text = await window.__preview.read("_story-library/series.md");
			await window.__preview.touch("_story-library/series.md", text.replace(/cover-image:.*\n/, ""));
		});
		await page.locator("[data-recent='0']").click();
		await page.waitForFunction(() => !!window.__app?.editors);
		await flipFace(page);
		await page.getByRole("tab", { name: "series" }).click();
		const cover = page.locator('[data-cover="series"]').first();
		await expect(cover).toHaveAttribute("data-state", "placeholder");
		const [box, svg] = await Promise.all([cover.boundingBox(), cover.getByRole("img", { name: "No cover" }).boundingBox()]);
		expect(Math.abs(svg!.width - box!.width / 2)).toBeLessThan(1.5);
		expect(Math.abs(svg!.x + svg!.width / 2 - (box!.x + box!.width / 2))).toBeLessThan(1.5);
		expect(await cover.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(await token(page, "--purpose-cover-empty"));
		expect(await cover.evaluate((e) => getComputedStyle(e).color)).toBe(await token(page, "--purpose-panel-bg")); // the overview is bg_dim
	});
});
