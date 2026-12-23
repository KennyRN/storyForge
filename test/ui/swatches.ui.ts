import { expect, test } from "@playwright/test";
import { openPreview, openSettingsDialog } from "./helpers";

// Settings' choice chips. Its colour swatches, and decision 159's line across one that can't be chosen, went with the Appearance page (decision 205): every colour is chosen in the
// theme mode, whose chips can always be chosen (Save says why when it can't write).

test.describe("Settings' choice chips", () => {
	test("in a read-only project they have the ordinary disabled look, with no line across them", async ({ page }) => {
		await openPreview(page, { readOnly: true });
		await page.evaluate(() => window.__preview.touch("_backstage/storyforge/project.md", "---\nformat-version: 99\n---\n")); // made by a newer storyForge: the project opens read-only
		await page.reload();
		await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
		await page.locator("[data-recent='0']").click();
		await page.waitForFunction(() => !!window.__app?.editors);
		await openSettingsDialog(page);
		const dialog = page.getByRole("dialog");
		// the text chips are not colours: they keep the ordinary disabled look, with no line across them
		const chips = dialog.getByRole("radio", { name: /A series|One standalone novel/ });
		await expect(chips).toHaveCount(2);
		for (const chip of await chips.all()) {
			await expect(chip).toBeDisabled();
			const s = await chip.evaluate((e) => ({ opacity: getComputedStyle(e).opacity, content: getComputedStyle(e, "::after").content }));
			expect(s).toEqual({ opacity: "0.6", content: "none" });
		}
	});
});
