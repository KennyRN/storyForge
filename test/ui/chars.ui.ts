import { expect, test, type Locator, type Page } from "@playwright/test";
import { DOC_END, DOC_START, flipFace, openPreview } from "./helpers";

// Edit ▸ Special Characters (Brief 31, in the place of Brief 10's button): the project's own characters, put in the editor the author last wrote in:
// the chapter, a Codex note, a plot note, the synopsis or the series description. It goes in as typing, the caret ends up just after it, one ⌘Z takes
// it back, and the submenu is greyed when there is nowhere safe. The preview has no native menu: a chosen item is its event, and what the window told
// Rust about the submenu (its rows and whether it is on) is recorded by the preview's host.

const MOD = "ControlOrMeta";
const BOOK = "_story-library/novel-aaa.md";
const SERIES = "_story-library/series.md";
const choose = (page: Page, character: string) => page.evaluate((c) => window.__preview.emit("menu", `char:${c}`), character);
const isOn = (page: Page) => page.evaluate(() => window.__preview.menuStates.at(-1)?.["special-characters"]);
const rows = (page: Page) => page.evaluate(() => window.__preview.menuCharacters);
const notices = (page: Page) => page.getByRole("region", { name: "Notices" });
const centre = (page: Page) => page.locator(".sf-slot--centre .cm-content");
const lore = (page: Page) => page.locator(".sf-slot--lore .cm-content");
const flipSide = (page: Page) => flipFace(page);
const onDisk = (page: Page, path: string): Promise<string> => page.evaluate((p) => window.__preview.read(p), path);
const lines = (box: Locator): Promise<string> => box.evaluate((el) => [...el.querySelectorAll(".cm-line")].map((l) => l.textContent ?? "").join("\n"));

async function openProject(page: Page, options: Parameters<typeof openPreview>[1] = {}): Promise<void> {
	await openPreview(page, options);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
/** Edit ▸ Special Characters ▸ æ. */
const pressAsh = (page: Page): Promise<void> => choose(page, "æ");
const endOf = async (box: Locator, page: Page) => {
	await box.click();
	await page.keyboard.press(DOC_END);
};

test.describe("Edit ▸ Special Characters: where it puts the character", () => {
	test("in the chapter, as typing, with the caret just after it, and one ⌘Z takes it back", async ({ page }) => {
		await openProject(page);
		await endOf(centre(page), page);
		await pressAsh(page);
		await expect(centre(page)).toBeFocused();
		expect(await lines(centre(page))).toMatch(/anything\.\s*$|anything\.æ$/m);
		expect((await lines(centre(page))).endsWith("æ")).toBe(true);
		await page.keyboard.type("Z"); // the caret was just after it
		expect((await lines(centre(page))).endsWith("æZ")).toBe(true);
		await page.keyboard.press(`${MOD}+z`); // takes back the Z, only
		expect((await lines(centre(page))).endsWith("æ")).toBe(true);
		await page.keyboard.press(`${MOD}+z`); // one more takes back the character, only
		expect((await lines(centre(page))).endsWith("æ")).toBe(false);
		expect((await lines(centre(page))).endsWith("anything.")).toBe(true);
	});

	test("in a Codex note open in the context panel, and not the chapter", async ({ page }) => {
		await openProject(page);
		const chapterBefore = await lines(centre(page));
		await page.locator(".sf-codex-tree [data-key]").filter({ hasText: "Jane" }).first().click();
		await expect(lore(page)).toBeVisible();
		await endOf(lore(page), page);
		await pressAsh(page);
		await expect(lore(page)).toBeFocused();
		expect((await lines(lore(page))).endsWith("æ")).toBe(true);
		expect(await lines(centre(page))).toBe(chapterBefore);
		await page.keyboard.press(`${MOD}+z`);
		expect((await lines(lore(page))).endsWith("æ")).toBe(false);
	});

	test("the editor last written in wins: chapter, then the note, then the chapter again", async ({ page }) => {
		await openProject(page);
		await page.locator(".sf-codex-tree [data-key]").filter({ hasText: "Jane" }).first().click();
		await endOf(lore(page), page);
		await endOf(centre(page), page); // the chapter is last
		await pressAsh(page);
		expect((await lines(centre(page))).endsWith("æ")).toBe(true);
		expect((await lines(lore(page))).endsWith("æ")).toBe(false);
		await endOf(lore(page), page);
		await pressAsh(page);
		expect((await lines(lore(page))).endsWith("æ")).toBe(true);
	});

	test("it goes in at the selection, replacing it, wherever the caret was left", async ({ page }) => {
		await openProject(page);
		await centre(page).click();
		await page.keyboard.press(DOC_START);
		await page.keyboard.press("Shift+ArrowRight");
		await page.keyboard.press("Shift+ArrowRight"); // "Sy" is selected
		await pressAsh(page);
		expect((await lines(centre(page))).startsWith("ænthetic")).toBe(true);
	});
});

const FIELDS = [
	{ name: "a plot note", file: BOOK, tab: "novel", box: (p: Page) => p.getByRole("textbox", { name: "Plot note for Chapter 1" }) }, // in the context panel (Brief 14): the chosen chapter's
	{ name: "the synopsis", file: BOOK, tab: "novel", box: (p: Page) => p.getByRole("region", { name: "Novel overview" }).getByRole("textbox", { name: /^Synopsis of / }), },
	{ name: "the series description", file: SERIES, tab: "series", box: (p: Page) => p.getByRole("region", { name: "Series overview" }).getByRole("textbox", { name: "Series description" }) },
] as const;

for (const f of FIELDS) {
	test.describe(`Edit ▸ Special Characters in ${f.name}`, () => {
		test("goes in at the caret, keeps the focus in the field, commits nothing by itself, and one ⌘Z takes it back", async ({ page }) => {
			await openProject(page);
			await flipSide(page);
			await page.getByRole("tab", { name: f.tab }).click();
			const box = f.box(page);
			await expect(box).toBeVisible();
			await endOf(box, page);
			await page.keyboard.type("x ");
			const before = await onDisk(page, f.file);
			await pressAsh(page);
			await expect(box).toBeFocused();
			expect((await lines(box)).endsWith("x æ")).toBe(true);
			await page.keyboard.type("Z");
			expect((await lines(box)).endsWith("x æZ")).toBe(true);
			expect(await onDisk(page, f.file)).toBe(before); // still only in the field: nothing was committed by the menu
			await page.keyboard.press(`${MOD}+z`); // the Z
			await page.keyboard.press(`${MOD}+z`); // one more: the character, and nothing else
			expect((await lines(box)).endsWith("x æ")).toBe(false);
			expect((await lines(box)).endsWith("x ")).toBe(true);
			// put it back and leave the field: now it is committed, as any typing is
			await pressAsh(page);
			await page.locator(".sf-overview-title").first().click();
			await expect.poll(async () => (await onDisk(page, f.file)).includes("æ")).toBe(true);
		});
	});
}

test.describe("Edit ▸ Special Characters: when it is greyed", () => {
	/** Greyed, and a choice that arrives all the same (the menu was open as things changed) puts nothing in and says why. */
	const off = async (page: Page, reason: RegExp) => {
		await expect.poll(() => isOn(page)).toBe(false);
		await pressAsh(page);
		await expect(notices(page)).toContainText(reason);
	};

	test("with no project open", async ({ page }) => {
		await openPreview(page);
		await expect.poll(() => isOn(page)).toBe(false);
		expect(await rows(page)).toEqual([]);
	});

	test("before any editor has been focused: the open chapter is the target; with no chapter open it is greyed", async ({ page }) => {
		await openProject(page);
		// forget where the author was (what a newly opened project starts with); the chapter is open and visible
		const cwd = process.cwd().replace(/\\/g, "/");
		const module = `/@fs${cwd.startsWith("/") ? "" : "/"}${cwd}/src/ui/editor/lastWriting.ts`; // the preview's own copy of the module the app loaded
		const forget = () => page.evaluate(async (m) => (await import(/* @vite-ignore */ m)).writingTestHooks.sfWritingTestHookForget(), module);
		await forget();
		await expect.poll(() => isOn(page)).toBe(true);
		await pressAsh(page);
		expect((await lines(centre(page))).includes("æ")).toBe(true); // at the chapter's own caret
		// with the chapter closed as well there is nowhere
		await page.evaluate(() => window.__app.editors!.close("centre"));
		await forget();
		await off(page, /Open a chapter/);
	});

	test("the chapter is covered by an overview", async ({ page }) => {
		await openProject(page);
		await endOf(centre(page), page);
		await expect.poll(() => isOn(page)).toBe(true);
		const before = await lines(centre(page));
		await flipSide(page);
		await page.getByRole("tab", { name: "series" }).click();
		await off(page, /Close the overview/);
		expect(await page.locator(".sf-slot--centre .cm-content").evaluate((el) => [...el.querySelectorAll(".cm-line")].map((l) => l.textContent ?? "").join("\n"))).toBe(before);
	});

	test("a dialog is open over the page", async ({ page }) => {
		await openProject(page);
		await endOf(centre(page), page);
		const before = await lines(centre(page));
		await page.evaluate(() => window.__preview.emit("menu", "settings"));
		await expect(page.getByRole("dialog")).toBeVisible();
		await pressAsh(page);
		await expect(notices(page)).toContainText(/Close the dialog/);
		expect(await lines(centre(page))).toBe(before);
	});

	test("a note that is read-only", async ({ page }) => {
		await openPreview(page);
		await page.evaluate(() => window.__preview.touch("_backstage/storyforge/project.md", "---\nformat-version: 99\n---\n"));
		await page.reload();
		await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
		await page.locator("[data-recent='0']").click();
		await page.waitForFunction(() => !!window.__app?.editors);
		await page.locator(".sf-codex-tree [data-key]").filter({ hasText: "Jane" }).first().click();
		await expect(lore(page)).toBeVisible();
		await off(page, /read-only/);
	});

	test("the note was closed", async ({ page }) => {
		await openProject(page);
		await page.locator(".sf-codex-tree [data-key]").filter({ hasText: "Jane" }).first().click();
		await endOf(lore(page), page);
		await expect.poll(() => isOn(page)).toBe(true);
		await page.locator(".sf-codex-tree [data-key]").filter({ hasText: "Jane" }).first().click(); // closes it
		await expect(lore(page)).toHaveCount(0);
		await off(page, /closed/);
	});

	test("the field's card was unmounted", async ({ page }) => {
		await openProject(page);
		await flipSide(page);
		await page.getByRole("tab", { name: "novel" }).click();
		await endOf(FIELDS[0].box(page), page);
		await expect.poll(() => isOn(page)).toBe(true);
		await page.getByRole("tab", { name: "series" }).click(); // the novel overview goes
		await expect(FIELDS[0].box(page)).toHaveCount(0);
		await off(page, /closed/);
	});
});

test.describe("Edit ▸ Special Characters: its rows", () => {
	const list = (page: Page, characters: string) => page.evaluate((c) => window.__preview.touch("_backstage/storyforge/project.md", `---\nformat-version: 1\ntyping-special-characters: ${c}\n---\n`), characters);

	test("are the project's own list, follow a change to it, and go when the project closes; a character that isn't on it is refused", async ({ page }) => {
		await openProject(page);
		await expect.poll(() => rows(page)).toEqual(["æ", "Æ", "œ", "Œ", "→", "←", "↑", "↓", "≠"]);
		await endOf(centre(page), page);
		const before = await lines(centre(page));
		await choose(page, "ð");
		expect(await lines(centre(page))).toBe(before);
		await page.evaluate(() => window.__preview.emit("menu", "settings"));
		const dialog = page.getByRole("dialog");
		await dialog.locator(".sf-settings-tabs").getByRole("tab", { name: "writing", exact: true }).click();
		await dialog.getByRole("tab", { name: "special characters" }).click();
		await dialog.getByLabel("Add to Special characters").fill("ð");
		await dialog.getByLabel("Add to Special characters").press("Enter");
		await expect.poll(async () => (await rows(page)).at(-1)).toBe("ð");
		await dialog.getByRole("button", { name: "Done" }).click();
		await choose(page, "ð");
		await expect.poll(() => lines(centre(page))).toBe(`${before}ð`);
		await page.evaluate(() => window.__preview.emit("menu", "close-project"));
		await expect.poll(() => rows(page)).toEqual([]);
	});

	test("an empty list is sent as empty (the menu then says there are none)", async ({ page }) => {
		await openPreview(page);
		await list(page, "[]");
		await page.reload();
		await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
		await page.locator("[data-recent='0']").click();
		await page.waitForFunction(() => !!window.__app?.editors);
		await expect.poll(() => isOn(page)).toBe(true);
		expect(await rows(page)).toEqual([]);
	});

	test("there is no button in the context panel, on either side", async ({ page }) => {
		await openProject(page);
		await expect(page.getByRole("button", { name: "Special characters" })).toHaveCount(0);
		await flipSide(page);
		for (const tab of ["codex", "series", "novel", "archive"]) {
			await page.getByRole("tab", { name: tab }).click();
			await expect(page.getByRole("button", { name: "Special characters" })).toHaveCount(0);
		}
	});
});
