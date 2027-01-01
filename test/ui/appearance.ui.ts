import { expect, test, type Page } from "@playwright/test";
import { flipFace, openPreview, openSettingsDialog } from "./helpers";

// Brief 13, commit 4: the settings sections.

async function openProject(page: Page): Promise<void> {
	await openPreview(page);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
const dialog = (page: Page) => page.getByRole("dialog");
async function openSettings(page: Page, section?: string, sub = ""): Promise<void> {
	await openSettingsDialog(page);
	await expect(dialog(page)).toBeVisible();
	if (section) await dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name: section.toLowerCase(), exact: true }).click();
	if (sub) await dialog(page).locator(".sf-settings-subtabs").getByRole("tab", { name: sub, exact: true }).click(); // the sub-pages of General
}
const projectMd = (page: Page) => page.evaluate(() => window.__preview.read("_backstage/storyforge/project.md").catch(() => ""));

test.describe("settings sections", () => {
	test("a list of sections down the side, one page at a time, and opening settings writes nothing", async ({ page }) => {
		await openProject(page);
		await openSettings(page);
		const tabs = dialog(page).locator(".sf-settings-tabs").getByRole("tab");
		expect(await tabs.allInnerTexts()).toEqual(["general", "writing", "sessions", "backups"]);
		expect(await dialog(page).locator(".sf-settings-subtabs").getByRole("tab").allInnerTexts()).toEqual(["general", "sidebar widths"]); // General is one entry with two sub-pages
		await expect(dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name: "general", exact: true })).toHaveAttribute("aria-selected", "true");
		await expect(dialog(page).getByRole("tabpanel")).toHaveCount(1);
		await expect(dialog(page).getByLabel("Opens in")).toBeVisible();
		await expect(dialog(page).getByLabel("Series numbering")).toBeVisible(); // general and story are one sub-page (Brief 19)
		await dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name: "general", exact: true }).focus();
		await page.keyboard.press("ArrowDown");
		await expect(dialog(page).getByRole("tab", { name: "writing", exact: true })).toHaveAttribute("aria-selected", "true");
		await expect(dialog(page).getByRole("tab", { name: "writing", exact: true })).toBeFocused();
		await expect(dialog(page).getByRole("button", { name: "fonts", exact: true })).toBeVisible(); // under the sections: it opens a page of the window, so it is not a tab
		expect(await projectMd(page)).toBe("");
	});

	test("the general sub-page holds the series-or-standalone choice and Numbering; choosing standalone writes story-kind and drops the series line", async ({ page }) => {
		await openProject(page);
		await openSettings(page, "General", "general");
		await expect(dialog(page).getByLabel("Series numbering")).toBeVisible();
		await expect(dialog(page).getByLabel("Chapter numbering")).toBeVisible();
		await expect(page.locator(".sf-nav-series")).toBeVisible();
		await dialog(page).getByRole("radio", { name: "One standalone novel" }).click();
		await expect.poll(() => projectMd(page)).toContain("story-kind: standalone");
		await expect(page.locator(".sf-nav-series")).toHaveCount(0);
		await dialog(page).getByRole("radio", { name: "A series" }).click();
		await expect(page.locator(".sf-nav-series")).toBeVisible();
	});

});

test.describe("the progress bars' colour", () => {
	test("a name on the bar reads 4.5:1 or more by measurement, and the heatmap shares the bar's colour", async ({ page }) => {
		await openProject(page);
		const lum = (c: string): number => {
			const [r, g, b] = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const ratio = (a: string, b: string): number => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
		const [fill, text, frame, heat] = await page.evaluate(() => ["data-fill", "text-on-data", "data-frame", "heat-d"].map((p) => { const i = document.createElement("i"); i.style.color = `var(--purpose-${p})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; }));
		expect(fill).toBe("rgb(135, 192, 166)");
		expect(ratio(text, fill)).toBeGreaterThanOrEqual(4.5);
		expect(ratio(text, frame)).toBeGreaterThan(1.4); // the name over the empty rail (decision 158), accepted by Kenny
		expect(heat).toBe(fill);
	});
});
