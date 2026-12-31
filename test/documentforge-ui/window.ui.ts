import { expect, type Locator, type Page, test } from "@playwright/test";
import type { PreviewApi } from "../../documentforge/src/preview/main";

/** documentForge's window over the real disk code. Every test starts with a fresh folder of made-up documents. */
const act = async (page: Page, action: string, body: object = {}): Promise<unknown> => {
	const r = (await (await page.request.post(`/__test/${action}`, { data: JSON.stringify(body) })).json()) as { ok?: unknown; err?: { message: string } };
	if (r.err) throw new Error(`${action}: ${r.err.message}`);
	return r.ok;
};
const start = async (page: Page, options: object = {}): Promise<void> => {
	await act(page, "reset", options);
	await page.goto("/index.html");
	await page.waitForSelector("html[data-ready]");
};
const emit = (page: Page, event: string, payload?: unknown): Promise<void> => page.evaluate(([e, p]) => (window as unknown as { preview: PreviewApi }).preview.emit(e as string, p), [event, payload] as const);
const outside = async (page: Page, action: string, body: { path: string }): Promise<void> => {
	await act(page, action, body);
	await emit(page, "watch-batch", { paths: [body.path], rescan: false });
};
const called = (page: Page, cmd: string): Promise<number> => page.evaluate((c) => (window as unknown as { preview: PreviewApi }).preview.calls.filter((x) => x.cmd === c).length, cmd);
/** As `called`, but only those the window has had its answer to. */
const answered = (page: Page, cmd: string): Promise<number> => page.evaluate((c) => (window as unknown as { preview: PreviewApi }).preview.calls.filter((x) => x.cmd === c && x.answered).length, cmd);

const row = (page: Page, name: string): Locator => page.getByRole("treeitem", { name, exact: true });
const main = (page: Page): Locator => page.getByRole("region", { name: "Main editor" });
const secondary = (page: Page): Locator => page.getByRole("region", { name: "Secondary editor" });
const text = (panel: Locator): Locator => panel.locator(".cm-content");
const notice = (page: Page): Locator => page.locator(".sf-notice-text");
const openBeside = async (page: Page, name: string): Promise<void> => {
	await row(page, name).click({ button: "right" });
	await page.getByRole("menuitem", { name: "Open in secondary editor" }).click();
};

test("shows the folder's documents, folders first, without folders that hold none", async ({ page }) => {
	await start(page);
	await expect(page.getByRole("heading", { name: "Allotment" })).toBeVisible();
	await expect(page.locator(".df-row-name")).toHaveText(["archive", "notes", "plans", "README.md"]);
	await row(page, "notes").click();
	await expect(page.locator(".df-row-name")).toHaveText(["archive", "notes", "pests.md", "sowing.md", "plans", "README.md"]);
	await row(page, "notes").click();
	await expect(row(page, "pests.md")).toHaveCount(0);
});

test("a click opens a document in the main editor, and the menu opens one in the secondary editor", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await expect(text(main(page))).toContainText("Allotment handbook");
	await row(page, "plans").click();
	await openBeside(page, "2026-plan.md");
	await expect(text(secondary(page))).toContainText("A rough order of work");
	await expect(text(main(page))).toContainText("Allotment handbook");
	await expect(text(secondary(page))).toBeFocused();
});

test("the button on a row opens it in the secondary editor", async ({ page }) => {
	await start(page);
	await row(page, "README.md").hover();
	await page.getByRole("button", { name: "Open in secondary editor" }).click();
	await expect(text(secondary(page))).toContainText("Allotment handbook");
	await expect(main(page)).toContainText("Choose a document");
});

test("both editors save their own document, exactly", async ({ page }) => {
	await start(page);
	const before = (await act(page, "read", { path: "README.md" })) as string;
	await row(page, "README.md").click();
	await expect(text(main(page))).toBeFocused();
	await page.keyboard.type("One. ");
	await row(page, "notes").click();
	await openBeside(page, "pests.md");
	await expect(text(secondary(page))).toBeFocused();
	await page.keyboard.type("Two. ");
	await expect.poll(() => act(page, "read", { path: "README.md" })).toBe(`One. ${before}`);
	await expect.poll(() => act(page, "read", { path: "notes/pests.md" })).toBe("Two. # Pests\n\nSlugs, mostly.\n");
	await expect(notice(page)).toHaveCount(0);
});

test("a document is in one panel at a time: opening it in the other moves it, with its unsaved text and its undo", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await expect(text(main(page))).toBeFocused();
	await page.keyboard.type("Moved. ");
	await openBeside(page, "README.md");
	await expect(text(secondary(page))).toContainText("Moved. ");
	await expect(main(page)).toContainText("Choose a document");
	await expect(text(secondary(page))).toBeFocused();
	await page.keyboard.press("ControlOrMeta+z");
	await expect(text(secondary(page))).not.toContainText("Moved. ");
	// The menu moves it back.
	await row(page, "README.md").click({ button: "right" });
	await page.getByRole("menuitem", { name: "Open in main editor" }).click();
	await expect(text(main(page))).toContainText("Allotment handbook");
	await expect(secondary(page)).toBeEmpty();
});

test("choosing another document saves the one it replaces at once", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await expect(text(main(page))).toBeFocused();
	await page.keyboard.type("Kept. ");
	await row(page, "notes").click();
	await row(page, "sowing.md").click();
	await expect(text(main(page))).toContainText("Sow thinly");
	expect(await act(page, "read", { path: "README.md" })).toMatch(/^Kept\. # Allotment/);
});

test("the tree works from the keyboard, menu included", async ({ page }) => {
	await start(page);
	await page.locator(".df-row").first().focus();
	await page.keyboard.press("ArrowDown");
	await page.keyboard.press("ArrowRight");
	await page.keyboard.press("ArrowDown");
	await expect(row(page, "pests.md")).toBeFocused();
	await page.keyboard.press("Shift+F10");
	await page.keyboard.press("ArrowDown");
	await page.keyboard.press("Enter");
	await expect(text(secondary(page))).toContainText("Slugs, mostly.");
	await row(page, "pests.md").focus();
	await page.keyboard.press("ArrowLeft");
	await expect(row(page, "notes")).toBeFocused();
	await page.keyboard.press("End");
	await page.keyboard.press("Enter");
	await expect(text(main(page))).toContainText("Allotment handbook");
});

test("a change made by another program shows at once; over unsaved text, the text is kept and the author told where", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await outside(page, "write", { path: "README.md", text: "# From elsewhere\n" } as { path: string });
	await expect(text(main(page))).toHaveText("# From elsewhere");
	await text(main(page)).click();
	await page.keyboard.type("Mine. ");
	await outside(page, "write", { path: "README.md", text: "# Again\n" } as { path: string });
	await expect(text(main(page))).toContainText("Again");
	await expect(notice(page)).toContainText("your text is saved at _df-recovery/README ");
	expect(await act(page, "read", { path: "README.md" })).toBe("# Again\n");
	const kept = /_df-recovery\/.*\.md/.exec((await notice(page).textContent()) ?? "")![0];
	expect(await act(page, "read", { path: kept })).toContain("Mine. ");
	// The recovery file is in the tree, to read and not to edit.
	await emit(page, "watch-batch", { paths: [kept], rescan: false });
	await row(page, "_df-recovery").click();
	await row(page, kept.slice("_df-recovery/".length)).click();
	await expect(main(page)).toContainText("Read-only: recovery files are kept as they are");
	await expect(text(main(page))).toContainText("Mine. ");
});

test("new, moved and deleted documents show in the tree, and an open one that has gone is closed", async ({ page }) => {
	await start(page);
	await outside(page, "write", { path: "new.md", text: "# New\n" } as { path: string });
	await row(page, "new.md").click();
	await expect(text(main(page))).toContainText("New");
	await outside(page, "remove", { path: "new.md" });
	await expect(notice(page)).toContainText("new.md was moved or deleted");
	await expect(main(page)).toContainText("Choose a document");
	await expect(row(page, "new.md")).toHaveCount(0);
});

test("a document deleted while it has unsaved text keeps that text in a recovery file", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await expect(text(main(page))).toBeFocused();
	await page.keyboard.type("Not lost. ");
	await outside(page, "remove", { path: "README.md" });
	await expect(notice(page).first()).toContainText("Your text is saved at _df-recovery/README ");
	const kept = /_df-recovery\/.*\.md/.exec((await notice(page).first().textContent()) ?? "")![0];
	expect(await act(page, "read", { path: kept })).toContain("Not lost. ");
	await expect(main(page)).toContainText("Choose a document");
});

test("opening another folder saves into the old one first, and cancelling the picker changes nothing", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await expect(text(main(page))).toBeFocused();
	await page.keyboard.type("Before. ");
	await act(page, "pick"); // cancelled
	await page.getByRole("button", { name: "Open another folder" }).click();
	await expect.poll(() => answered(page, "pick_folder")).toBe(1); // while a picker is open, another isn't
	await expect(text(main(page))).toContainText("Before. ");
	await act(page, "pick", { name: "Second", files: { "README.md": "# Second\n" } });
	await emit(page, "menu", "open-folder");
	await expect(page.getByRole("heading", { name: "Second" })).toBeVisible();
	await expect(main(page)).toContainText("Choose a document");
	expect(await act(page, "read", { path: "README.md" })).toBe("# Second\n");
	// Back in the first folder, with its document open as it was left.
	await emit(page, "menu", "recent:1");
	await expect(page.getByRole("heading", { name: "Allotment" })).toBeVisible();
	await expect(text(main(page))).toContainText("Before. ");
	expect(await act(page, "read", { path: "README.md" })).toMatch(/^Before\. # Allotment/);
});

test("closing saves both documents before it lets the app quit, and the next start is as it was left", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await expect(text(main(page))).toBeFocused();
	await page.keyboard.type("A. ");
	await row(page, "notes").click();
	await openBeside(page, "pests.md");
	await expect(text(secondary(page))).toBeFocused();
	await page.keyboard.type("B. ");
	await emit(page, "close-requested");
	await expect.poll(() => called(page, "quit_ready")).toBe(1);
	expect(await act(page, "read", { path: "README.md" })).toMatch(/^A\. /);
	expect(await act(page, "read", { path: "notes/pests.md" })).toMatch(/^B\. /);
	await page.reload();
	await page.waitForSelector("html[data-ready]");
	await expect(text(main(page))).toContainText("A. ");
	await expect(text(secondary(page))).toContainText("B. ");
	await expect(row(page, "sowing.md")).toBeVisible();
});

test("the dividers resize the panels by mouse and keyboard, and nothing overlaps in a small window", async ({ page }) => {
	await start(page);
	const width = async (l: Locator): Promise<number> => (await l.boundingBox())!.width;
	const divider = page.getByRole("separator", { name: "Width of the secondary editor" });
	const before = await width(secondary(page));
	const box = (await divider.boundingBox())!;
	await page.mouse.move(box.x, 300);
	await page.mouse.down();
	await page.mouse.move(box.x - 80, 300, { steps: 4 });
	await page.mouse.up();
	expect(Math.abs((await width(secondary(page))) - before - 80)).toBeLessThanOrEqual(2);
	await page.getByRole("separator", { name: "Width of the file list" }).focus();
	await page.keyboard.press("ArrowRight");
	expect(await width(page.locator(".df-tree-panel"))).toBe(276);
	await page.setViewportSize({ width: 800, height: 500 });
	await expect.poll(() => width(main(page))).toBeGreaterThanOrEqual(320);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(800);
});

test("with no folder there is one thing to do, and undo and find reach the editor last used", async ({ page }) => {
	await start(page, { start: true });
	await act(page, "pick", { name: "First", files: { "a.md": "alpha\n", "b.md": "beta\n" } });
	await page.getByRole("button", { name: "Open Folder…" }).click();
	await row(page, "a.md").click();
	await openBeside(page, "b.md");
	await expect(text(secondary(page))).toBeFocused();
	await page.keyboard.type("x");
	await emit(page, "menu", "undo");
	await expect(text(secondary(page))).toHaveText("beta");
	await emit(page, "menu", "redo");
	await expect(text(secondary(page))).toHaveText("xbeta");
	await emit(page, "menu", "find");
	await expect(secondary(page).locator(".cm-search")).toBeVisible();
	await expect(main(page).locator(".cm-search")).toHaveCount(0);
});

test("a document that can't be opened says why, and leaves the panel alone", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await outside(page, "write", { path: "both.md", text: "x" } as { path: string });
	await expect(row(page, "both.md")).toBeVisible();
	await act(page, "remove", { path: "both.md" });
	await row(page, "both.md").click();
	await expect(notice(page)).toContainText("Could not open both.md");
	await expect(text(main(page))).toContainText("Allotment handbook");
});

test("the three panels are cards on one background, level at the top and foot; the right one is blank until it is used, and again after", async ({ page }) => {
	await start(page);
	const box = async (l: Locator) => (await l.boundingBox())!;
	const cards = page.locator(".df-tree, .df-card");
	// Nothing open: the list, and the main panel with its card.
	await expect(cards).toHaveCount(2);
	await expect(main(page).locator(".df-card")).toBeVisible();
	await expect(secondary(page)).toBeEmpty();
	const blank = await box(secondary(page));
	expect(blank.width).toBeGreaterThan(200);
	const empty = await box(main(page).locator(".df-card"));
	await row(page, "README.md").click();
	await row(page, "notes").click();
	await openBeside(page, "pests.md");
	await expect(cards).toHaveCount(3);
	const [list, centre, right] = await Promise.all([0, 1, 2].map((i) => box(cards.nth(i))));
	expect(centre).toEqual(empty); // opening a document doesn't move the panel
	for (const c of [centre, right]) {
		expect(c.y).toBe(list.y);
		expect(c.y + c.height).toBe(list.y + list.height);
	}
	expect(centre.x - (list.x + list.width)).toBeCloseTo(29, 0); // the gap, and the divider in the middle of it
	expect(right.x - (centre.x + centre.width)).toBeCloseTo(29, 0);
	// The cards have nothing over them: no name, no button.
	await expect(main(page).getByRole("button")).toHaveCount(0);
	expect(await main(page).evaluate((e) => e.childElementCount)).toBe(1);
	// The document's button in the list closes it, as does its menu.
	await row(page, "pests.md").getByRole("button", { name: "Close secondary editor" }).click();
	await expect(secondary(page)).toBeEmpty();
	await openBeside(page, "pests.md");
	await expect(cards).toHaveCount(3);
	await row(page, "pests.md").click({ button: "right" });
	await page.getByRole("menuitem", { name: "Close", exact: true }).click();
	await expect(secondary(page)).toBeEmpty();
	expect(await box(secondary(page))).toEqual(blank);
	// A document that isn't open has nothing to close. The main one closes from its menu, and its panel stays.
	await row(page, "sowing.md").click({ button: "right" });
	await expect(page.getByRole("menuitem", { name: "Close", exact: true })).toHaveCount(0);
	await page.keyboard.press("Escape");
	await row(page, "README.md").click({ button: "right" });
	await page.getByRole("menuitem", { name: "Close", exact: true }).click();
	await expect(main(page)).toContainText("Choose a document");
	expect(await box(main(page).locator(".df-card"))).toEqual(empty);
});

test("the list is drawn as the Codex is: a folder's icon after its name, a line beside an open folder's contents, a filled block on the open document", async ({ page }) => {
	await start(page);
	await expect(page.locator(".df-group")).toHaveCount(0);
	await row(page, "notes").click();
	const group = page.locator(".df-group");
	await expect(group).toHaveCount(1);
	await expect(group.getByRole("treeitem")).toHaveCount(2);
	await expect(page.locator('.df-row[data-kind="file"] > .sf-icon')).toHaveCount(0);
	const at = await page.evaluate(() => {
		const rect = (s: string, i = 0) => document.querySelectorAll(s)[i].getBoundingClientRect();
		const folder = [...document.querySelectorAll<HTMLElement>(".df-row")].find((r) => r.dataset.path === "notes")!;
		const line = getComputedStyle(document.querySelector(".df-group")!, "::before");
		return {
			name: folder.querySelector(".df-row-name")!.getBoundingClientRect(),
			icon: folder.querySelector(".sf-icon")!.getBoundingClientRect(),
			line: rect(".df-group").left + parseFloat(line.left),
			block: rect(".df-group .df-row").left,
			inside: rect(".df-group .df-row-name").left,
		};
	});
	expect(at.icon.left - at.name.right).toBeCloseTo(12, 0); // 0.75em of 16px
	expect(at.line).toBeCloseTo(at.name.left, 0); // under the start of the folder's name
	expect(at.block - at.line).toBeCloseTo(2, 0); // the block starts where the line ends
	expect(at.inside - at.name.left).toBeCloseTo(8, 0);
	await row(page, "pests.md").click();
	await page.mouse.move(700, 400);
	const css = (l: Locator, p: string) => l.evaluate((e, q) => getComputedStyle(e).getPropertyValue(q), p);
	expect(await css(row(page, "pests.md"), "background-color")).toBe(await css(page.locator(".df-tree"), "color"));
	expect(await css(row(page, "pests.md"), "color")).toBe(await css(page.locator(".df-tree"), "background-color"));
});

test("a click on the document in the secondary editor closes it, saved, and leaves the main one; so does Return", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await row(page, "notes").click();
	await openBeside(page, "pests.md");
	await expect(text(secondary(page))).toBeFocused();
	await page.keyboard.type("Kept. ");
	await row(page, "pests.md").click();
	await expect(secondary(page)).toBeEmpty();
	await expect(text(main(page))).toContainText("Allotment handbook");
	expect(await act(page, "read", { path: "notes/pests.md" })).toMatch(/^Kept\. # Pests/);
	// Closed, it is a document like any other: a click opens it in the main editor, and another leaves it there.
	await row(page, "pests.md").click();
	await expect(text(main(page))).toContainText("Kept. ");
	await row(page, "pests.md").click();
	await expect(text(main(page))).toContainText("Kept. ");
	await openBeside(page, "sowing.md");
	await expect(text(secondary(page))).toContainText("Sow thinly");
	await row(page, "sowing.md").focus();
	await page.keyboard.press("Enter");
	await expect(secondary(page)).toBeEmpty();
	// A double-click is one choice: it closes, and doesn't open again in the main editor.
	await openBeside(page, "sowing.md");
	await expect(text(secondary(page))).toContainText("Sow thinly");
	await row(page, "sowing.md").dblclick();
	await expect(secondary(page)).toBeEmpty();
	await expect(text(main(page))).toContainText("Kept. ");
});
