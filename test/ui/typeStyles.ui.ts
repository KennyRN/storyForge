import { expect, test, type Page } from "@playwright/test";
import { openPreview } from "./helpers";

// Brief 18 (decision 123): the type styles as `project.md` stores them.

async function openProject(page: Page): Promise<void> {
	await openPreview(page);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
const projectMd = (page: Page) => page.evaluate(() => window.__preview.read("_backstage/storyforge/project.md").catch(() => ""));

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
