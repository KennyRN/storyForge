import { expect, test, type Page } from "@playwright/test";
import { DOC_END, DOC_START, flipFace, openPreview, openSettingsDialog, seedProjectMd } from "./helpers";

// Typewriter scrolling (Brief 23 §1): the caret's line is held at a set height while the author writes or moves the caret from the keyboard.
const CH1 = "_story-library/aaa/ch-a1.md";
const SETTINGS = "_backstage/storyforge/project.md";
const LONG = Array.from({ length: 90 }, (_, i) => (i % 3 === 2 ? "" : `Paragraph ${i} of the long chapter, with enough words in it that the line wraps at least once in the readable column of the editor.`)).join("\n");
const scroller = (page: Page) => page.locator(".sf-slot--centre .cm-scroller");
const content = (page: Page) => page.locator(".sf-slot--centre .cm-content");
const top = (page: Page) => scroller(page).evaluate((e) => e.scrollTop);
const onDisk = (page: Page, path: string) => page.evaluate((p) => window.__preview.read(p).catch(() => ""), path);
const lastCheck = (page: Page) => page.evaluate(() => window.__preview.menuChecks[window.__preview.menuChecks.length - 1]?.["typewriter-scrolling"]);
const lastEnabled = (page: Page) => page.evaluate(() => window.__preview.menuStates[window.__preview.menuStates.length - 1]?.["typewriter-scrolling"]);
const menu = (page: Page, id: string) => page.evaluate((i) => window.__preview.emit("menu", i), id);

/** How far down the box the middle of the caret sits, in pixels from the set height. */
const off = (page: Page, height = 0.5) =>
	page.evaluate((h) => {
		const box = document.querySelector(".sf-slot--centre .cm-scroller")!;
		const caret = document.querySelector(".sf-slot--centre .cm-cursor-primary")!.getBoundingClientRect();
		return Math.abs((caret.top + caret.bottom) / 2 - box.getBoundingClientRect().top - box.clientHeight * h);
	}, height);
const held = (page: Page, height = 0.5) => expect.poll(() => off(page, height)).toBeLessThan(3);
/** The scroll position once it has stopped moving. */
async function settled(page: Page): Promise<number> {
	await page.waitForTimeout(350);
	return top(page);
}

async function openChapter(page: Page, options: { text?: string; settings?: string | null } = {}): Promise<void> {
	await openPreview(page);
	await page.evaluate(([p, t]) => window.__preview.touch(p, t), [CH1, options.text ?? LONG]);
	const settings = options.settings === undefined ? "typewriter-scrolling: true" : options.settings;
	if (settings) await page.evaluate(([p, t]) => window.__preview.touch(p, t), [SETTINGS, `---\nformat-version: 1\n${settings}\n---\n`]);
	await page.reload();
	await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
	await page.evaluate((p) => window.__app.editors!.open("centre", p), CH1);
	await expect(content(page)).toBeVisible();
	await content(page).focus();
}
/** Puts the caret in the middle of the chapter, held. */
async function middle(page: Page, height = 0.5): Promise<void> {
	await page.keyboard.press(DOC_START);
	for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowDown");
	await held(page, height);
}

test.describe("typewriter scrolling", () => {
	test("is off by default: no class, no extra room, and the caret isn't held", async ({ page }) => {
		await openChapter(page, { settings: null });
		await page.keyboard.press(DOC_START);
		for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowDown");
		await settled(page);
		expect(await off(page)).toBeGreaterThan(50);
		await expect(page.locator(".sf-typewriter")).toHaveCount(0);
		expect(await content(page).evaluate((e) => parseFloat(getComputedStyle(e).paddingBottom))).toBeCloseTo(800 * 0.3, 0);
		expect(await lastCheck(page)).toBe(false);
	});

	for (const [name, height] of [["middle", 1 / 2], ["third", 1 / 3]] as const) {
		test(`holds the line at the ${name} for typing, Return, deleting, arrows, Page Down and undo`, async ({ page }) => {
			await openChapter(page, { settings: `typewriter-scrolling: true\ntypewriter-line: ${name}` });
			await middle(page, height);
			await page.keyboard.type("Some new words. ");
			await held(page, height);
			for (let i = 0; i < 4; i++) await page.keyboard.press("Enter");
			await held(page, height);
			await page.keyboard.press("Backspace");
			await held(page, height);
			await page.keyboard.press("ArrowUp");
			await held(page, height);
			await page.keyboard.press("PageDown");
			await held(page, height);
			await page.keyboard.press("ControlOrMeta+z");
			await held(page, height);
		});
	}

	test("the chapter's end rises to the set height, and find brings a far match to it", async ({ page }) => {
		await openChapter(page);
		await page.keyboard.press(DOC_START);
		await page.keyboard.press(DOC_END);
		await held(page);
		await page.keyboard.press("Enter");
		await page.keyboard.type("The very last line.");
		await held(page);
		await page.keyboard.press(DOC_START);
		await expect.poll(() => top(page)).toBe(0);
		await menu(page, "find");
		await page.keyboard.type("Paragraph 52 ");
		await page.keyboard.press("Enter");
		await expect
			.poll(() =>
				page.evaluate(() => {
					const box = document.querySelector(".sf-slot--centre .cm-scroller")!;
					const hit = document.querySelector(".sf-slot--centre .cm-searchMatch-selected")?.getBoundingClientRect();
					return hit ? Math.abs((hit.top + hit.bottom) / 2 - box.getBoundingClientRect().top - box.clientHeight / 2) : 999;
				}),
			)
			.toBeLessThan(3);
	});

	test("a jump made during a glide always lands: the older glide lets go", async ({ page }) => {
		await openChapter(page);
		// The jump arrives in the same frame as a step of the glide, so the step's own measuring is what carries the jump out: at each step in turn, the last included.
		for (let step = 1; step <= 12; step++) {
			await page.keyboard.press(DOC_END);
			await page.keyboard.press("Enter");
			await settled(page);
			await page.evaluate(
				(frames) =>
					new Promise<void>((resolve) => {
						const view = (window.__app.editors as any).slots.centre.occupant.mounted.view;
						let n = 0;
						const watch = (): void => {
							if (n++ === frames) {
								view.dispatch({ selection: { anchor: 0 }, scrollIntoView: true, userEvent: "select" });
								return resolve();
							}
							requestAnimationFrame(watch);
						};
						requestAnimationFrame(watch);
						view.dispatch({ ...view.state.replaceSelection("\n"), scrollIntoView: true, userEvent: "input" });
					}),
				step,
			);
			expect(await settled(page), `step ${step}`).toBe(0);
		}
	});

	test("a click and a drag never move the text; the next keystroke does", async ({ page }) => {
		await openChapter(page);
		await middle(page);
		const before = await settled(page);
		const box = (await scroller(page).boundingBox())!;
		await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.85);
		expect(await settled(page)).toBe(before);
		await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.7);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height * 0.3, { steps: 5 });
		await page.mouse.up();
		expect(await settled(page)).toBe(before);
		await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height * 0.8);
		expect(await settled(page)).toBe(before);
		await page.keyboard.press("ArrowRight");
		await held(page);
		expect(await top(page)).toBeGreaterThan(before);
	});

	test("the wheel scrolls freely, and a keystroke brings the caret's line back", async ({ page }) => {
		await openChapter(page);
		await middle(page);
		const box = (await scroller(page).boundingBox())!;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.mouse.wheel(0, 1500);
		const away = await settled(page);
		expect(await settled(page)).toBe(away);
		await page.keyboard.type("x");
		await held(page);
	});

	test("the chapter's top is the same with it on and off, and above the set height nothing moves", async ({ page }) => {
		const lines = () => page.evaluate(() => [...document.querySelectorAll(".sf-slot--centre .cm-line")].slice(0, 8).map((l) => l.getBoundingClientRect().top));
		await openChapter(page, { settings: null });
		await page.keyboard.press(DOC_START);
		const without = await lines();
		await seedProjectMd(page, "typewriter-scrolling: true");
		await expect(page.locator(".sf-slot--centre .sf-typewriter")).toHaveCount(1);
		expect(await lines()).toEqual(without);
		await page.keyboard.press("ArrowDown");
		await page.keyboard.press("ArrowDown");
		await settled(page);
		expect(await lines()).toEqual(without);
	});

	test("a short chapter never moves", async ({ page }) => {
		await openChapter(page, { text: "One line.\n\nAnother line." });
		await page.keyboard.press(DOC_END);
		await page.keyboard.type(" And a few more words.");
		expect(await settled(page)).toBe(0);
		expect(await scroller(page).evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0);
	});

	test("a change of layout, and turning it on, wait for the next keystroke", async ({ page }) => {
		await openChapter(page, { settings: null });
		await page.keyboard.press(DOC_START);
		for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowDown");
		const before = await settled(page);
		await seedProjectMd(page, "typewriter-scrolling: true");
		expect(await settled(page)).toBe(before);
		await page.keyboard.press("ArrowDown");
		await held(page);
		const at = await settled(page);
		await page.setViewportSize({ width: 1280, height: 700 });
		expect(await settled(page)).toBe(at);
		await page.keyboard.press("ArrowDown");
		await held(page);
	});

	test("holding an arrow key never leaves the caret off screen", async ({ page }) => {
		await openChapter(page);
		await page.keyboard.press(DOC_START);
		for (let i = 0; i < 60; i++) {
			await page.keyboard.press(i % 10 === 9 ? "PageDown" : "ArrowDown");
			const shown = await page.evaluate(
				() =>
					new Promise<boolean>((resolve) =>
						requestAnimationFrame(() =>
							requestAnimationFrame(() => {
								const box = document.querySelector(".sf-slot--centre .cm-scroller")!.getBoundingClientRect();
								const caret = document.querySelector(".sf-slot--centre .cm-cursor-primary")?.getBoundingClientRect();
								resolve(!!caret && caret.top >= box.top - 1 && caret.bottom <= box.bottom + 1);
							}),
						),
					),
			);
			expect(shown, `press ${i}`).toBe(true);
		}
	});

	test("it glides, and jumps with reduced motion", async ({ page }) => {
		const steps = async (): Promise<number> => {
			await page.evaluate(() => {
				const box = document.querySelector(".sf-slot--centre .cm-scroller")!;
				const seen = new Set<number>();
				const start = box.scrollTop;
				(window as unknown as { seen: Set<number> }).seen = seen;
				const watch = (): void => void (box.scrollTop !== start && seen.add(box.scrollTop), requestAnimationFrame(watch));
				watch();
			});
			await page.keyboard.press("PageDown");
			await page.waitForTimeout(400);
			return page.evaluate(() => (window as unknown as { seen: Set<number> }).seen.size);
		};
		await openChapter(page);
		await middle(page);
		await settled(page);
		expect(await steps()).toBeGreaterThan(2);
		await page.emulateMedia({ reducedMotion: "reduce" });
		await settled(page);
		expect(await steps()).toBe(1);
	});

	test("the menu item and the setting stay in step, and only its own key is written", async ({ page }) => {
		await openChapter(page, { settings: null });
		const chapter = await onDisk(page, CH1);
		expect(await onDisk(page, SETTINGS)).toBe("");
		await expect.poll(() => lastEnabled(page)).toBe(true);
		await menu(page, "typewriter-scrolling");
		await expect.poll(() => onDisk(page, SETTINGS)).toContain("typewriter-scrolling: true");
		expect(await onDisk(page, SETTINGS)).not.toContain("typewriter-line");
		await expect.poll(() => lastCheck(page)).toBe(true);
		await openSettingsDialog(page);
		const dialog = page.getByRole("dialog");
		await dialog.getByRole("tab", { name: "writing", exact: true }).click();
		await expect(dialog.getByLabel("typewriter scrolling")).toBeChecked();
		await expect(dialog.getByLabel("caret line")).toHaveValue("middle");
		await dialog.getByLabel("caret line").selectOption({ label: "a third of the way down" });
		await expect.poll(() => onDisk(page, SETTINGS)).toContain("typewriter-line: third");
		await dialog.getByLabel("typewriter scrolling").uncheck();
		await expect.poll(() => lastCheck(page)).toBe(false);
		await expect(page.locator(".sf-slot--centre .sf-typewriter")).toHaveCount(0);
		expect(await onDisk(page, CH1)).toBe(chapter);
	});

	test("typing saves the same bytes with it on and off", async ({ page }) => {
		const saved: string[] = [];
		for (const settings of [null, "typewriter-scrolling: true"]) {
			await openChapter(page, { settings });
			await page.keyboard.press(DOC_END);
			await page.keyboard.type(" The same words.");
			await page.keyboard.press("Enter");
			await page.keyboard.type("Again.");
			await expect.poll(() => onDisk(page, CH1), { timeout: 5000 }).toContain("Again.");
			saved.push(await onDisk(page, CH1));
		}
		expect(saved[1]).toBe(saved[0]);
	});

	test("only the chapter editor has it, and the menu item is off where settings can't be changed", async ({ page }) => {
		await openChapter(page);
		await page.evaluate(() => window.__app.editors!.open("lore", "Codex/Jane.md"));
		await expect(page.locator(".sf-slot--lore .cm-editor")).toHaveCount(1);
		await expect(page.locator(".sf-slot--lore .sf-typewriter")).toHaveCount(0);
		await flipFace(page);
		await expect(page.locator(".sf-typewriter")).toHaveCount(1);
		await seedProjectMd(page, "typewriter-scrolling: true");
		await page.evaluate(([p, t]) => window.__preview.touch(p, t), [SETTINGS, "---\nformat-version: 99\n---\n"]);
		await page.evaluate((p) => window.__preview.emit("watch-batch", { paths: [p], rescan: false }), SETTINGS);
		await expect.poll(() => lastEnabled(page)).toBe(false);
	});
});
