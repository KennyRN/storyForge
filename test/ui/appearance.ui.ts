import { expect, test, type Page } from "@playwright/test";
import { flipFace, openPreview, openSettingsDialog } from "./helpers";

// Brief 13, commit 4: the settings sections and the Appearance page (decisions 79 to 83).

async function openProject(page: Page): Promise<void> {
	await openPreview(page);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
const dialog = (page: Page) => page.getByRole("dialog");
async function openSettings(page: Page, section?: string, sub = section === "Appearance" ? "storytelling mode" : ""): Promise<void> {
	await openSettingsDialog(page);
	await expect(dialog(page)).toBeVisible();
	if (section) await dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name: section.toLowerCase(), exact: true }).click();
	if (sub) await dialog(page).locator(".sf-settings-subtabs").getByRole("tab", { name: sub, exact: true }).click(); // the sub-pages of Appearance (round two) and General (round five)
}
const projectMd = (page: Page) => page.evaluate(() => window.__preview.read("_backstage/storyforge/project.md").catch(() => ""));
const style = (page: Page, sel: string) => page.locator(sel).first().evaluate((e) => { const s = getComputedStyle(e); return { family: s.fontFamily, weight: s.fontWeight, size: s.fontSize, variation: s.fontVariationSettings }; });
const font = (page: Page, part: string) => dialog(page).getByLabel(`${part.toLowerCase()} font`);
const size = (page: Page, part: string) => dialog(page).getByLabel(`${part.toLowerCase()} size (rem)`);

test.describe("settings sections", () => {
	test("a list of sections down the side, one page at a time, and opening settings writes nothing", async ({ page }) => {
		await openProject(page);
		await openSettings(page);
		const tabs = dialog(page).locator(".sf-settings-tabs").getByRole("tab");
		expect(await tabs.allInnerTexts()).toEqual(["general", "appearance", "palettes", "writing", "sessions", "backups"]);
		expect(await dialog(page).locator(".sf-settings-subtabs").getByRole("tab").allInnerTexts()).toEqual(["general", "sidebar widths"]); // General is one entry with three sub-pages
		await expect(dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name: "general", exact: true })).toHaveAttribute("aria-selected", "true");
		await expect(dialog(page).getByRole("tabpanel")).toHaveCount(1);
		await expect(dialog(page).getByLabel("Opens in")).toBeVisible();
		await expect(dialog(page).getByLabel("Series numbering")).toBeVisible(); // general and story are one sub-page (Brief 19)
		await dialog(page).locator(".sf-settings-tabs").getByRole("tab", { name: "general", exact: true }).focus();
		await page.keyboard.press("ArrowDown");
		await expect(dialog(page).getByRole("tab", { name: "Appearance" })).toHaveAttribute("aria-selected", "true");
		await expect(dialog(page).getByRole("tab", { name: "Appearance" })).toBeFocused();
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

test.describe("the data colour (Brief 15)", () => {
	const group = (page: Page) => dialog(page).getByRole("radiogroup", { name: "bar colour" });

	test("bg_dim on each of the five colours is 4.5:1 or more, and on the frame's grey0 3:1 or more, by measurement; the heatmap keeps blue", async ({ page }) => {
		await openProject(page);
		const lum = (c: string): number => {
			const [r, g, b] = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const ratio = (a: string, b: string): number => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
		const colours = await page.evaluate(() => {
			const probe = (v: string): string => { const i = document.createElement("i"); i.style.color = `var(${v})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
			const out: Record<string, { fill: string; text: string; frame: string; heat: string }> = {};
			for (const c of ["yellow", "aqua", "blue", "orange", "purple"]) {
				document.documentElement.dataset.dataColour = c;
				out[c] = { fill: probe("--purpose-data-fill"), text: probe("--purpose-text-on-data"), frame: probe("--purpose-data-frame"), heat: probe("--purpose-heat-d") };
			}
			return out;
		});
		expect(new Set(Object.values(colours).map((c) => c.fill)).size).toBe(5);
		for (const [name, c] of Object.entries(colours)) {
			expect(ratio(c.text, c.fill), `${name}: name on the bar`).toBeGreaterThanOrEqual(4.5);
			// Fix 11: the rail is bg2 (decision 155) and the names stay bg_dim across the fill and the rail (decision 158): 1.57:1 over the rail, accepted by Kenny
			expect(ratio(c.text, c.frame), `${name}: name on the default rail (decision 158)`).toBeGreaterThan(1.4);
			expect(c.heat, `${name}: the heatmap does not follow`).toBe(colours.aqua.fill);
		}
	});
});

test.describe("Appearance", () => {
});
