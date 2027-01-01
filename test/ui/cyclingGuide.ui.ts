import { expect, test, type Page } from "@playwright/test";
import { DOC_END, DOC_START, openPreview, openSettingsDialog, seedProjectMd, shot } from "./helpers";

// The cycling guide (Brief 23 §2): a line under each paragraph where the chapter's word count passes another multiple of the cycle length.
const CH1 = "_story-library/aaa/ch-a1.md";
const SETTINGS = "_backstage/storyforge/project.md";
const SENTENCE = "The road ran down to the harbour, where the boats lay still and nobody had yet lit a lamp against the evening. "; // 22 words
const PARAGRAPH = SENTENCE.repeat(5).trim(); // 110 words
const LONG = Array.from({ length: 20 }, () => PARAGRAPH).join("\n\n"); // 2,200 words
const slot = (page: Page) => page.locator(".sf-slot--centre");
const content = (page: Page) => slot(page).locator(".cm-content");
const lines = (page: Page) => slot(page).locator(".sf-cycling-guide-line");
const onDisk = (page: Page, path: string) => page.evaluate((p) => window.__preview.read(p).catch(() => ""), path);

async function openChapter(page: Page, settings: string | null, text = LONG): Promise<void> {
	await openPreview(page);
	await page.evaluate(([p, t]) => window.__preview.touch(p, t), [CH1, text]);
	if (settings) await page.evaluate(([p, t]) => window.__preview.touch(p, t), [SETTINGS, `---\nformat-version: 1\n${settings}\n---\n`]);
	await page.reload();
	await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
	await page.evaluate((p) => window.__app.editors!.open("centre", p), CH1);
	await expect(content(page)).toBeVisible();
	await content(page).focus();
}
/** Which paragraphs (drawn lines of the editor, from 0) a guide line sits on the foot of, with the line's width against the text's. */
const under = (page: Page) =>
	page.evaluate(() => {
		const box = document.querySelector(".sf-slot--centre .cm-content")!;
		const rows = [...box.querySelectorAll(":scope > *")].map((r) => r.getBoundingClientRect());
		return [...document.querySelectorAll(".sf-slot--centre .sf-cycling-guide-line")].map((g) => {
			const r = g.getBoundingClientRect();
			const at = rows.findIndex((b) => Math.abs(b.bottom - r.bottom) < 1);
			return { at, wide: at >= 0 && Math.abs(rows[at].left - r.left) < 1 && Math.abs(rows[at].width - r.width) < 1 };
		});
	});
const places = (page: Page) => page.evaluate(() => [...document.querySelectorAll(".sf-slot--centre .cm-line")].map((l) => l.getBoundingClientRect().top));

test.describe("the cycling guide", () => {
	test("is off by default; turned on, its line is under the paragraph that passes 300 words, and nothing moves", async ({ page }) => {
		await openChapter(page, null);
		await expect(lines(page)).toHaveCount(0);
		const before = await places(page);
		await seedProjectMd(page, "cycling-guide: true\ncycle-length: 300");
		await expect.poll(() => under(page)).toContainEqual({ at: 4, wide: true }); // 330 words at the third paragraph, with the empty lines between
		expect(await places(page)).toEqual(before);
		await shot(page, "cycling-guide");
	});

	test("follows the text as it is typed, and scrolled; the bytes saved are the same", async ({ page }) => {
		const saved: string[] = [];
		for (const settings of [null, "cycling-guide: true\ncycle-length: 300"]) {
			await openChapter(page, settings, `${PARAGRAPH}\n\n${PARAGRAPH}\n\n${SENTENCE.repeat(3).trim()}`); // 286 words
			await page.keyboard.press(DOC_END);
			await page.keyboard.type(" one two three four five six seven eight nine ten eleven twelve thirteen");
			if (settings) await expect(lines(page)).toHaveCount(0);
			await page.keyboard.type(" fourteen");
			if (settings) await expect.poll(() => under(page)).toEqual([{ at: 4, wide: true }]);
			await expect.poll(() => onDisk(page, CH1), { timeout: 5000 }).toContain("thirteen fourteen");
			saved.push(await onDisk(page, CH1));
		}
		expect(saved[1]).toBe(saved[0]);
		await openChapter(page, "cycling-guide: true\ncycle-length: 300");
		await page.keyboard.press(DOC_START);
		await page.keyboard.press(DOC_END);
		await expect.poll(() => under(page)).toContainEqual(expect.objectContaining({ wide: true }));
		expect((await under(page)).every((u) => u.wide)).toBe(true);
	});

	test("sits under a table that is drawn as its grid, and never takes a click", async ({ page }) => {
		await openChapter(page, "cycling-guide: true\ncycle-length: 300", `First.\n\n${SENTENCE.repeat(13).trim()}\n\n| a | b |\n|---|---|\n| ${SENTENCE.trim()} | d |\n\nLast.`);
		await page.keyboard.press(DOC_START);
		await slot(page).locator(".cm-scroller").evaluate((e) => (e.scrollTop = e.scrollHeight));
		await expect(slot(page).locator(".sf-table")).toBeVisible();
		await expect(lines(page)).toHaveCount(1);
		const line = (await lines(page).boundingBox())!;
		const table = (await slot(page).locator(".sf-table-wrap").boundingBox())!;
		expect(Math.abs(line.y + line.height - table.y - table.height)).toBeLessThan(1);
		expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".sf-cycling-guide"), [line.x + 20, line.y])).toBe(false);
	});

	test("is not on the editing side, nor in a Codex entry, and comes back with storytelling", async ({ page }) => {
		await openChapter(page, "cycling-guide: true\ncycle-length: 300");
		await expect(lines(page).first()).toBeVisible();
		await page.evaluate(() => window.__app.editors!.open("lore", "Codex/Jane.md"));
		await expect(page.locator(".sf-slot--lore .cm-editor")).toHaveCount(1);
		await expect(page.locator(".sf-slot--lore .sf-cycling-guide")).toHaveCount(0);
		await page.evaluate(() => window.__app.showSide("editing"));
		await expect(page.locator(".sf-cycling-guide")).toHaveCount(0);
		await page.evaluate(() => window.__app.showSide("storytelling"));
		await expect(lines(page).first()).toBeVisible();
	});

	test("Settings turns it on and sets its length, writing only what changed", async ({ page }) => {
		await openChapter(page, null);
		await openSettingsDialog(page);
		const dialog = page.getByRole("dialog");
		await dialog.getByRole("tab", { name: "writing", exact: true }).click();
		await expect(dialog.getByLabel("cycle length")).toHaveValue("500");
		await dialog.getByLabel("cycling guide").check();
		await expect.poll(() => onDisk(page, SETTINGS)).toContain("cycling-guide: true");
		expect(await onDisk(page, SETTINGS)).not.toContain("cycle-length");
		await shot(page, "cycling-guide-settings");
		await dialog.getByLabel("cycle length").selectOption({ label: "750 words" });
		await expect.poll(() => onDisk(page, SETTINGS)).toContain("cycle-length: 750");
	});
});
