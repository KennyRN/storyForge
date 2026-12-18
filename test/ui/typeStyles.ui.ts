import { expect, test, type Page } from "@playwright/test";
import { flipFace, openPreview, openSettingsDialog } from "./helpers";

// Brief 18 (decision 123): the two base fonts, the type styles and Settings ▸ Appearance in three groups.

async function openProject(page: Page): Promise<void> {
	await openPreview(page);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
const dialog = (page: Page) => page.getByRole("dialog");
const subtab = (page: Page, name: string) => dialog(page).locator(".sf-settings-subtabs").getByRole("tab", { name, exact: true });
async function openAppearance(page: Page, sub?: string): Promise<void> {
	await openSettingsDialog(page);
	await dialog(page).getByRole("tab", { name: "appearance", exact: true }).click();
	if (sub) await subtab(page, sub).click();
}
const projectMd = (page: Page) => page.evaluate(() => window.__preview.read("_backstage/storyforge/project.md").catch(() => ""));
const look = (page: Page, sel: string) => page.locator(sel).first().evaluate((e) => { const s = getComputedStyle(e); return { family: s.fontFamily, weight: s.fontWeight, size: s.fontSize }; });

test.describe("type styles", () => {
	test("a rail colour stored by 1.11.1 or earlier (a grey, a data colour) draws the default and is not rewritten (decision 155)", async ({ page }) => {
		await openProject(page);
		const before = await projectMd(page);
		for (const stored of ["grey1", "yellow"]) {
			await page.evaluate((v) => window.__preview.touch("_backstage/storyforge/project.md", `---\nformat-version: 1\nrail-colour: ${v}\n---\n`), stored);
			await page.evaluate(() => window.__preview.emit("watch-batch", { paths: ["_backstage/storyforge/project.md"], rescan: false }));
			await expect(page.locator("html")).toHaveAttribute("data-rail-colour", "bg2");
			expect(await projectMd(page)).toContain(`rail-colour: ${stored}`); // read, never rewritten
		}
		expect(before).not.toContain("rail-colour: grey1");
	});

});
