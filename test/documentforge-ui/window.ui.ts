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
/** The shell says that a file of the notebook changed. */
const changed = async (page: Page, path: string, notebook?: string): Promise<void> => emit(page, "watch-batch", { notebook: await act(page, "id", { in: notebook }), paths: [path], rescan: false });
const outside = async (page: Page, action: string, body: { path: string }): Promise<void> => {
	await act(page, action, body);
	await changed(page, body.path);
};
const called = (page: Page, cmd: string): Promise<number> => page.evaluate((c) => (window as unknown as { preview: PreviewApi }).preview.calls.filter((x) => x.cmd === c).length, cmd);
/** As `called`, but only those the window has had its answer to. */
const answered = (page: Page, cmd: string): Promise<number> => page.evaluate((c) => (window as unknown as { preview: PreviewApi }).preview.calls.filter((x) => x.cmd === c && x.answered).length, cmd);

/** A document's row, by its file name. The list shows it without ".md". */
const row = (page: Page | Locator, file: string): Locator => page.getByRole("treeitem", { name: file.replace(/\.md$/, ""), exact: true });
const main = (page: Page): Locator => page.getByRole("region", { name: "Main editor" });
const secondary = (page: Page): Locator => page.getByRole("region", { name: "Secondary editor" });
const text = (panel: Locator): Locator => panel.locator(".cm-content");
const name = (page: Page, notebook: string): Locator => page.getByRole("button", { name: `Notebook: ${notebook}`, exact: true });
const notice = (page: Page): Locator => page.locator(".sf-notice-text");
const openBeside = async (page: Page, name: string): Promise<void> => {
	await row(page, name).click({ button: "right" });
	await page.getByRole("menuitem", { name: "Open in Secondary Editor" }).click();
};

test("shows the folder's documents, folders first, without folders that hold none", async ({ page }) => {
	await start(page);
	await expect(name(page, "Allotment")).toBeVisible();
	await expect(page.locator(".df-row-name")).toHaveText(["archive", "notes", "plans", "README"]);
	await row(page, "notes").click();
	await expect(page.locator(".df-row-name")).toHaveText(["archive", "notes", "pests", "sowing", "plans", "README"]);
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
	await page.getByRole("button", { name: "Open in Secondary Editor" }).click();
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
	await page.getByRole("menuitem", { name: "Open in Main Editor" }).click();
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
	await changed(page, kept);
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
	await name(page, "Allotment").click();
	await page.getByRole("button", { name: "Open Notebook" }).click();
	await expect.poll(() => answered(page, "pick_folder")).toBe(1); // while a picker is open, another isn't
	await expect(text(main(page))).toContainText("Before. ");
	await act(page, "pick", { name: "Second", files: { "README.md": "# Second\n" } });
	await emit(page, "menu", "open-folder");
	await expect(name(page, "Second")).toBeVisible();
	await expect(main(page)).toContainText("Choose a document");
	expect(await act(page, "read", { path: "README.md" })).toBe("# Second\n");
	// Back in the first folder, with its document open as it was left.
	await emit(page, "menu", "recent:1");
	await expect(name(page, "Allotment")).toBeVisible();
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
	await page.getByRole("separator", { name: "Width of the notebooks" }).focus();
	await page.keyboard.press("ArrowRight");
	expect(await width(page.locator(".df-tree-panel"))).toBe(276);
	await page.setViewportSize({ width: 800, height: 500 });
	await expect.poll(() => width(main(page))).toBeGreaterThanOrEqual(320);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(800);
});

test("with no folder there is one thing to do, and undo and find reach the editor last used", async ({ page }) => {
	await start(page, { start: true });
	await act(page, "pick", { name: "First", files: { "a.md": "alpha\n", "b.md": "beta\n" } });
	await page.getByRole("button", { name: "Open Notebook" }).click();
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
	const top = await box(name(page, "Allotment")); // the notebook's box shows where the editors' tops are
	expect(top.y).toBe(28); // just under the band with the window's buttons and the chevron
	expect([top.x, top.width]).toEqual([list.x, list.width]);
	for (const c of [centre, right]) {
		expect(c.y).toBe(top.y);
		expect(c.y + c.height).toBe(list.y + list.height);
	}
	expect(centre.x - (list.x + list.width)).toBeCloseTo(29, 0); // the gap, and the divider in the middle of it
	expect(right.x - (centre.x + centre.width)).toBeCloseTo(29, 0);
	// The cards have nothing over them: no name, no button.
	await expect(main(page).getByRole("button")).toHaveCount(0);
	expect(await main(page).evaluate((e) => e.childElementCount)).toBe(1);
	// A click on the document in the list closes it, as does its menu.
	await row(page, "pests.md").click();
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
	await expect(row(page, "pests.md")).toHaveAttribute("aria-selected", "true"); // opening draws the list again
	const css = (l: Locator, p: string) => l.evaluate((e, q) => getComputedStyle(e).getPropertyValue(q), p);
	expect(await css(row(page, "pests.md"), "background-color")).toBe(await css(page.locator(".df-tree"), "color"));
	expect(await css(row(page, "pests.md"), "color")).toBe(await css(page.locator("body"), "background-color"));
	// The notebook's name stands out from them.
	const name = page.locator(".sf-select-current-title");
	expect([await css(name, "font-size"), await css(name, "font-weight")]).toEqual(["18px", "600"]);
	expect([await css(row(page, "pests.md"), "font-size"), await css(row(page, "pests.md"), "font-weight")]).toEqual(["16px", "400"]);
});

test("a mark on its row says which panel a document is open in: one chevron for the centre, two for the right", async ({ page }) => {
	await start(page);
	const mark = (name: string): Locator => row(page, name).locator(".df-row-action");
	await row(page, "notes").click();
	await row(page, "README.md").click();
	await row(page, "pests.md").hover();
	await mark("pests.md").click(); // under the pointer, the button that opens it on the right
	await page.mouse.move(700, 400);
	await expect(mark("README.md")).toBeVisible();
	await expect(mark("pests.md")).toBeVisible();
	const chevrons = (name: string): Promise<number> => mark(name).locator("path").evaluate((p) => p.getAttribute("d")!.split("a1 1 0 0 0 1.414 1.414").length - 1);
	expect([await chevrons("README.md"), await chevrons("pests.md")]).toEqual([1, 2]);
	await expect(page.locator(".df-row-action:visible")).toHaveCount(2);
	// Another block for the right one, in the same family.
	const fill = (name: string): Promise<string> => row(page, name).evaluate((r) => getComputedStyle(r).backgroundColor);
	expect([await fill("README.md"), await fill("pests.md")]).toEqual(["rgb(130, 159, 196)", "rgb(96, 128, 166)"]);
});

test("a click on a row's chevron swaps the two panels' documents, with their unsaved words and undo; with one empty, the document changes sides", async ({ page }) => {
	await start(page);
	const mark = (name: string): Locator => row(page, name).locator(".df-row-action");
	await row(page, "notes").click();
	await row(page, "README.md").click();
	await openBeside(page, "pests.md");
	await text(main(page)).click();
	await page.keyboard.press("Home");
	await page.keyboard.type("Swapped ");
	await mark("README.md").click();
	await expect(text(secondary(page))).toContainText("Swapped ");
	await expect(text(main(page))).toContainText("Slugs, mostly.");
	await expect.poll(() => act(page, "read", { path: "README.md" })).toContain("Swapped ");
	await text(secondary(page)).click();
	await emit(page, "menu", "undo");
	await expect(text(secondary(page))).not.toContainText("Swapped ");
	await page.waitForTimeout(600); // a second click soon after is a double-click, which counts once
	await mark("README.md").click();
	await expect(text(main(page))).toContainText("Allotment handbook");
	await expect(text(secondary(page))).toContainText("Slugs, mostly.");
	await row(page, "pests.md").click(); // closes it
	await expect(secondary(page)).toBeEmpty();
	await mark("README.md").click();
	await expect(text(secondary(page))).toContainText("Allotment handbook");
	await expect(main(page)).toContainText("Choose a document");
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

const books = (page: Page): Locator => page.locator(".df-notebook");
const book = (page: Page, notebook: string): Locator => page.getByRole("region", { name: notebook, exact: true });
const pick = (page: Page, notebook: string, files: Record<string, string>): Promise<unknown> => act(page, "pick", { name: notebook, files });
const menu = async (page: Page, ...items: string[]): Promise<void> => {
	await page.getByRole("button", { name: "Notebooks menu" }).click();
	for (const i of items) await page.getByRole("menuitem", { name: i, exact: true }).last().click(); // the submenu's, where both have it
};
const dialog = (page: Page): Locator => page.getByRole("dialog", { name: "Favourite Notebooks" });
const favouriteOpen = async (page: Page, notebook: string): Promise<void> => {
	await menu(page, "Favourite Notebooks");
	await dialog(page).getByRole("button", { name: `Add ${notebook} to Favourites`, exact: true }).click();
	await expect(dialog(page).getByRole("textbox", { name: `Name of ${notebook}` })).toBeVisible();
	await dialog(page).getByRole("button", { name: "Done" }).click();
};
/** Opens a second notebook below the first. */
const another = async (page: Page, notebook = "Second", nth = "Second"): Promise<void> => {
	await pick(page, notebook, { "README.md": `# ${notebook}\n`, "b.md": "beta\n" });
	await menu(page, `Open ${nth} Notebook`);
	await expect(name(page, notebook)).toBeVisible();
};
/** The names in the list, and the icons under them. */
const listed = (page: Page): Locator => page.getByRole("list", { name: "Notebooks" }).locator(".sf-select-row");
const action = (page: Page, n: string): Locator => page.getByRole("list", { name: "Notebooks" }).getByRole("button", { name: n, exact: true });

test("the notebook's name opens the list of favourites; choosing one puts it in this one's place", async ({ page }) => {
	await start(page);
	await name(page, "Allotment").click();
	await expect(page.getByRole("list", { name: "Notebooks" })).toHaveText(""); // icons, and no words
	await expect(listed(page)).toHaveCount(0);
	// The heart fills, and empties again, with the list still open.
	await action(page, "Add Allotment to Favourites").click();
	await expect(action(page, "Remove Allotment from Favourites")).toBeFocused();
	await expect(listed(page)).toHaveText(["Allotment"]);
	await action(page, "Remove Allotment from Favourites").click();
	await expect(listed(page)).toHaveCount(0);
	await action(page, "Add Allotment to Favourites").click();
	await expect(listed(page)).toHaveText(["Allotment"]);
	await page.keyboard.press("Escape");
	await pick(page, "Second", { "b.md": "beta\n" });
	await name(page, "Allotment").click();
	await expect(listed(page)).toHaveText(["Allotment"]);
	await action(page, "Open Notebook").click();
	await expect(books(page)).toHaveCount(1);
	await name(page, "Second").click();
	await listed(page).getByText("Allotment").click();
	await expect(name(page, "Allotment")).toBeVisible();
	await expect(books(page)).toHaveCount(1);
	// By keyboard: an arrow opens it, Escape closes it.
	await name(page, "Allotment").focus();
	await page.keyboard.press("ArrowDown");
	await expect(listed(page).first()).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(listed(page)).toHaveCount(0);
	await expect(name(page, "Allotment")).toBeFocused();
});

test("a second notebook opens below the first, and each saves into its own folder, though the files have the same name", async ({ page }) => {
	await start(page);
	await another(page);
	await expect(books(page)).toHaveCount(2);
	await row(book(page, "Allotment"), "README.md").click();
	await expect(text(main(page))).toBeFocused();
	await page.keyboard.type("One. ");
	const second = row(book(page, "Second"), "README.md");
	await expect(second).toHaveAttribute("aria-selected", "false"); // the other README is the open one
	await second.click({ button: "right" });
	await page.getByRole("menuitem", { name: "Open in Secondary Editor" }).click();
	await expect(text(secondary(page))).toBeFocused();
	await page.keyboard.type("Two. ");
	await expect.poll(() => act(page, "read", { path: "README.md", in: "Second" })).toBe("Two. # Second\n");
	await expect.poll(() => act(page, "read", { path: "README.md", in: "Allotment" })).toMatch(/^One\. # Allotment/);
	// A change outside reaches only its own notebook's document.
	await act(page, "write", { path: "README.md", in: "Second", text: "# Elsewhere\n" });
	await changed(page, "README.md", "Second");
	await expect(text(secondary(page))).toHaveText("# Elsewhere");
	await expect(text(main(page))).toContainText("One. ");
	await expect(notice(page)).toHaveCount(0);
});

test("closing a notebook saves and closes its documents only; the last one can't be closed", async ({ page }) => {
	await start(page);
	await another(page);
	await row(book(page, "Allotment"), "README.md").click();
	await row(book(page, "Second"), "b.md").click({ button: "right" });
	await page.getByRole("menuitem", { name: "Open in Secondary Editor" }).click();
	await expect(text(secondary(page))).toBeFocused();
	await page.keyboard.type("Kept. ");
	await name(page, "Second").click();
	await action(page, "Close Second").click();
	await expect(books(page)).toHaveCount(1);
	await expect(secondary(page)).toBeEmpty();
	await expect(text(main(page))).toContainText("Allotment handbook");
	await name(page, "Allotment").click();
	await expect(action(page, "Close Allotment")).toHaveCount(0);
	await page.keyboard.press("Escape");
	await emit(page, "menu", "recent:0"); // in place of the one that is left
	await expect(text(secondary(page))).toHaveText("Kept. beta"); // as it was left
	await expect(main(page)).toContainText("Choose a document");
});

test("a folder that is open can't be opened again beside itself, and nothing changes", async ({ page }) => {
	await start(page);
	await another(page);
	await emit(page, "menu", "recent:1");
	await expect(notice(page)).toContainText("The folder could not be opened: it is open already");
	await expect(books(page)).toHaveCount(2);
	await expect(name(page, "Second")).toBeVisible();
});

test("dragging between two notebooks shares the panel out, the names stay put, and the next start has them as they were", async ({ page }) => {
	await start(page);
	await another(page);
	const height = async (i: number): Promise<number> => (await books(page).nth(i).boundingBox())!.height;
	expect(Math.abs((await height(0)) - (await height(1)))).toBeLessThanOrEqual(1);
	const line = page.getByRole("separator", { name: "Height of Allotment" });
	const at = (await line.boundingBox())!;
	const [a, b, named] = [await height(0), await height(1), (await name(page, "Second").boundingBox())!.height];
	await page.mouse.move(at.x + 60, at.y);
	await page.mouse.down();
	await page.mouse.move(at.x + 60, at.y - 150, { steps: 5 });
	await page.mouse.up();
	expect(Math.abs((await height(0)) - (a - 150))).toBeLessThanOrEqual(1);
	expect(Math.abs((await height(1)) - (b + 150))).toBeLessThanOrEqual(1);
	expect((await name(page, "Second").boundingBox())!.height).toBe(named);
	// The name stays where it is while the documents scroll.
	await row(book(page, "Allotment"), "notes").click();
	await row(book(page, "Allotment"), "plans").click();
	const tree = book(page, "Allotment").locator(".df-list");
	const nameAt = (await name(page, "Allotment").boundingBox())!;
	await page.setViewportSize({ width: 1280, height: 420 });
	await tree.evaluate((e) => (e.scrollTop = 1000));
	expect(await tree.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
	expect(await name(page, "Allotment").boundingBox()).toEqual(nameAt);
	await page.setViewportSize({ width: 1280, height: 800 });
	const left = await height(0);
	await emit(page, "close-requested");
	await expect.poll(() => called(page, "quit_ready")).toBe(1);
	await page.reload();
	await page.waitForSelector("html[data-ready]");
	await expect(books(page)).toHaveCount(2);
	expect(Math.abs((await height(0)) - left)).toBeLessThanOrEqual(1);
});

test("the favourites' names are the app's own, and show everywhere; each says where it is", async ({ page }) => {
	await start(page);
	await favouriteOpen(page, "Allotment");
	await pick(page, "Work", { "w.md": "work\n" });
	await menu(page, "Favourite Notebooks");
	await dialog(page).getByRole("button", { name: "Add a Notebook…" }).click();
	await expect(dialog(page).locator(".df-favourites-place")).toHaveText([/^~\/\d+\/Allotment$/, /^~\/\d+\/Work$/]);
	await dialog(page).getByRole("textbox", { name: "Name of Allotment" }).fill("The plot");
	await dialog(page).getByRole("button", { name: "Done" }).click(); // leaving the box keeps the name
	await expect(name(page, "The plot")).toBeVisible();
	await expect(dialog(page)).toHaveCount(0);
	// A favourite opens as another notebook; one that is open can't be chosen again.
	await page.getByRole("button", { name: "Notebooks menu" }).click();
	await page.getByRole("menuitem", { name: "Open Second Notebook" }).click();
	await expect(page.getByRole("menuitem", { name: "The plot" })).toHaveAttribute("aria-disabled", "true");
	await page.getByRole("menuitem", { name: "Work" }).click();
	await expect(books(page)).toHaveCount(2);
	await menu(page, "Favourite Notebooks");
	// Cleared, the folder's own name is back. Taken off, the notebook stays open.
	await dialog(page).getByRole("textbox", { name: "Name of Allotment" }).fill("");
	await page.keyboard.press("Enter");
	await expect(dialog(page).getByRole("textbox", { name: "Name of Allotment" })).toHaveValue("Allotment");
	await dialog(page).getByRole("button", { name: "Remove Work from Favourites" }).click();
	await expect(dialog(page).getByRole("button", { name: /^Remove / })).toHaveCount(1);
	await expect(dialog(page).getByRole("button", { name: "Add Work to Favourites" })).toBeVisible(); // still open, and to be added again
	await page.keyboard.press("Escape");
	await expect(books(page)).toHaveCount(2);
});

test("a pinned notebook stays: another opens below it, not in its place, and it can't be closed; an unpinned one gives way", async ({ page }) => {
	await start(page);
	await another(page);
	const pin = (n: string): Locator => page.getByRole("button", { name: n, exact: true });
	const opacity = (l: Locator): Promise<string> => l.evaluate((e) => getComputedStyle(e).opacity);
	await page.mouse.move(700, 400);
	expect(await opacity(pin("Pin Allotment"))).toBe("0"); // only with the pointer on the name
	await name(page, "Allotment").hover();
	expect(await opacity(pin("Pin Allotment"))).toBe("1");
	await pin("Pin Allotment").click();
	await page.mouse.move(700, 400);
	expect(await opacity(pin("Unpin Allotment"))).toBe("1");
	await name(page, "Allotment").click();
	await expect(action(page, "Close Allotment")).toHaveCount(0);
	await pick(page, "Third", { "c.md": "gamma\n" });
	await action(page, "Open Notebook").click();
	await expect(name(page, "Third")).toBeVisible();
	await expect(books(page)).toHaveCount(3);
	await pick(page, "Fourth", { "d.md": "delta\n" });
	await name(page, "Third").click();
	await action(page, "Open Notebook").click();
	await expect(name(page, "Fourth")).toBeVisible();
	await expect(name(page, "Third")).toHaveCount(0);
	await expect(books(page)).toHaveCount(3);
	// The next start has all of them, and still the one pin.
	await emit(page, "close-requested");
	await expect.poll(() => called(page, "quit_ready")).toBe(1);
	await page.reload();
	await page.waitForSelector("html[data-ready]");
	await expect(books(page)).toHaveCount(3);
	await expect(page.locator(".df-notebook.is-pinned")).toHaveCount(1);
	await name(page, "Allotment").click();
	await page.keyboard.press("Escape");
	await pin("Unpin Allotment").click();
	await page.mouse.move(700, 400);
	await page.locator("body").evaluate(() => (document.activeElement as HTMLElement).blur());
	expect(await opacity(pin("Pin Allotment"))).toBe("0");
	await name(page, "Allotment").click();
	await expect(action(page, "Close Allotment")).toBeVisible();
});

test("a notebook collapses to its name, the others have the room, and its document stays open", async ({ page }) => {
	await start(page);
	await another(page);
	await row(book(page, "Allotment"), "README.md").click();
	const before = (await book(page, "Second").boundingBox())!.height;
	const fold = page.getByRole("button", { name: "Hide the documents in Allotment" });
	await fold.click();
	const unfold = page.getByRole("button", { name: "Show the documents in Allotment" });
	await expect(unfold).toBeFocused();
	await expect(name(page, "Allotment")).toBeVisible();
	await expect(row(book(page, "Allotment"), "README.md")).toBeHidden();
	expect((await book(page, "Second").boundingBox())!.height).toBeGreaterThan(before + 200);
	await expect(page.getByRole("separator", { name: /^Height of/ })).toHaveCount(0); // nothing to share
	await expect(text(main(page))).toContainText("Allotment handbook");
	await emit(page, "close-requested");
	await expect.poll(() => called(page, "quit_ready")).toBe(1);
	await page.reload();
	await page.waitForSelector("html[data-ready]");
	await unfold.click();
	await expect(row(book(page, "Allotment"), "README.md")).toBeVisible();
	expect(Math.abs((await book(page, "Second").boundingBox())!.height - before)).toBeLessThanOrEqual(1);
});

const home = (page: Page): Locator => page.locator(".df-home");
const paths = (of: Locator): Promise<(string | undefined)[]> => of.locator(".df-row").evaluateAll((rows) => rows.map((r) => (r as HTMLElement).dataset.path));
/** Drags a row onto another: to just above its middle, or just below. */
const dragRow = async (page: Page, from: Locator, to: Locator, where: "above" | "below" = "above"): Promise<void> => {
	const a = (await from.boundingBox())!;
	await page.mouse.move(a.x + 20, a.y + a.height / 2);
	await page.mouse.down();
	await page.mouse.move(a.x + 26, a.y + a.height / 2 + 6, { steps: 2 }); // the zone shows, and what is below it moves
	const b = (await to.boundingBox())!;
	await page.mouse.move(b.x + 30, b.y + b.height * (where === "above" ? 0.25 : 0.75), { steps: 4 });
	await page.mouse.up();
};

test("the home zone: what is dragged there stays at the top in the author's order, the rest is from A to Z, and no file moves", async ({ page }) => {
	await start(page, { files: { "a.md": "a\n", "b.md": "b\n", "c.md": "c\n", "box/x.md": "x\n", "box/y.md": "y\n", "box/z.md": "z\n" } });
	const list = page.locator(".df-list");
	await expect(home(page)).toBeHidden();
	await dragRow(page, row(page, "c.md"), home(page));
	expect(await paths(home(page))).toEqual(["c.md"]);
	expect(await paths(list)).toEqual(["box", "a.md", "b.md"]);
	await expect(main(page)).toContainText("Choose a document"); // a drag is not a click
	await dragRow(page, row(page, "a.md"), row(page, "c.md"), "above");
	expect(await paths(home(page))).toEqual(["a.md", "c.md"]);
	await dragRow(page, row(page, "a.md"), row(page, "c.md"), "below");
	expect(await paths(home(page))).toEqual(["c.md", "a.md"]);
	// A folder brings what is in it, and that is put in order by hand too.
	await dragRow(page, row(page, "box"), row(page, "a.md"), "below");
	await row(page, "box").click();
	expect(await paths(home(page))).toEqual(["c.md", "a.md", "box", "box/x.md", "box/y.md", "box/z.md"]);
	await dragRow(page, row(page, "z.md"), row(page, "x.md"), "above");
	expect(await paths(home(page))).toEqual(["c.md", "a.md", "box", "box/z.md", "box/x.md", "box/y.md"]);
	// Something new goes last in the folder; below the zone, in its place from A to Z.
	await act(page, "write", { path: "box/n.md", text: "n\n" });
	await act(page, "write", { path: "aa.md", text: "aa\n" });
	await changed(page, "box/n.md");
	await expect.poll(() => paths(home(page))).toEqual(["c.md", "a.md", "box", "box/z.md", "box/x.md", "box/y.md", "box/n.md"]);
	expect(await paths(list)).toEqual(["aa.md", "b.md"]);
	// Escape leaves it all as it was. Dragged back down, a document is in its place again.
	const at = (await row(page, "c.md").boundingBox())!;
	await page.mouse.move(at.x + 20, at.y + 5);
	await page.mouse.down();
	await page.mouse.move(at.x + 20, at.y + 300, { steps: 3 });
	await page.keyboard.press("Escape");
	await page.mouse.up();
	expect((await paths(home(page)))[0]).toBe("c.md");
	await dragRow(page, row(page, "a.md"), row(page, "b.md"));
	expect(await paths(list)).toEqual(["a.md", "aa.md", "b.md"]);
	// By the menu, and after the next start.
	await row(page, "b.md").click({ button: "right" });
	await page.getByRole("menuitem", { name: "Move to Home" }).click();
	await row(page, "c.md").click({ button: "right" });
	await page.getByRole("menuitem", { name: "Move Out of Home" }).click();
	const left = ["box", "box/z.md", "box/x.md", "box/y.md", "box/n.md", "b.md"];
	expect(await paths(home(page))).toEqual(left);
	await emit(page, "close-requested");
	await expect.poll(() => called(page, "quit_ready")).toBe(1);
	await page.reload();
	await page.waitForSelector("html[data-ready]");
	expect(await paths(home(page))).toEqual(left);
	expect(await act(page, "read", { path: "box/z.md" })).toBe("z\n");
});

test("dragging a row selects no text in the editors, and the empty home zone is a dashed row with a house and no words", async ({ page }) => {
	await start(page);
	await row(page, "README.md").click();
	await text(main(page)).click({ position: { x: 120, y: 60 } });
	const from = (await row(page, "plans").boundingBox())!;
	await page.mouse.move(from.x + 20, from.y + 8);
	await page.mouse.down();
	await page.mouse.move(from.x + 60, from.y - 40, { steps: 4 });
	await expect(home(page)).toBeVisible();
	await expect(home(page)).toHaveText("");
	await expect(home(page).locator(".sf-icon")).toBeVisible();
	expect(await home(page).evaluate((e) => getComputedStyle(e.firstElementChild!).borderTopStyle)).toBe("dashed");
	await page.mouse.move(700, 300, { steps: 4 });
	expect(await page.evaluate(() => document.getSelection()!.toString())).toBe("");
	await page.mouse.up();
	await expect(home(page)).toBeHidden();
	expect(await page.evaluate(() => document.getSelection()!.toString())).toBe("");
	// A row still takes the keyboard from a press.
	await row(page, "plans").click();
	await expect(row(page, "plans")).toBeFocused();
});

test("with everything at home the zone scrolls, and there is still somewhere to drag things back to", async ({ page }) => {
	const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`box/${i}.md`, "x\n"]));
	await start(page, { files: many });
	await dragRow(page, row(page, "box"), home(page));
	await row(page, "box").click();
	expect(await home(page).evaluate((e) => e.scrollHeight > e.clientHeight + 50)).toBe(true);
	const list = page.locator(".df-list");
	expect((await list.boundingBox())!.height).toBeGreaterThanOrEqual(40);
	await dragRow(page, row(page, "box"), list);
	await expect(home(page)).toBeHidden();
	expect((await paths(list)).slice(0, 2)).toEqual(["box", "box/0.md"]);
});

test("a favourite opens from the dialog, in the notebook's place or beside the others, and the names count the notebooks", async ({ page }) => {
	await start(page);
	for (const n of ["Work", "Recipes"]) {
		await pick(page, n, { "w.md": "work\n" });
		await menu(page, "Favourite Notebooks");
		await dialog(page).getByRole("button", { name: "Add a Notebook…" }).click();
		await expect(dialog(page).getByRole("textbox", { name: `Name of ${n}` })).toBeVisible();
		await dialog(page).getByRole("button", { name: "Done" }).click();
	}
	const press = async (n: string): Promise<void> => {
		await menu(page, "Favourite Notebooks");
		await dialog(page).getByRole("button", { name: n, exact: true }).click();
		await expect(dialog(page)).toHaveCount(0);
	};
	await press("Open Notebook: Work");
	await expect(name(page, "Work")).toBeVisible();
	await expect(books(page)).toHaveCount(1);
	await press("Open Second Notebook: Recipes");
	await expect(books(page)).toHaveCount(2);
	await menu(page, "Favourite Notebooks");
	await expect(dialog(page).getByRole("button", { name: "Open Third Notebook: Work" })).toBeDisabled(); // it is open
	await page.keyboard.press("Escape");
	await pick(page, "Letters", { "l.md": "l\n" });
	await menu(page, "Open Third Notebook", "Open Notebook"); // with favourites, a list of them first
	await expect(books(page)).toHaveCount(3);
});

test("a notebook that has gone by the next start is named, and the others open", async ({ page }) => {
	await start(page);
	await another(page);
	await act(page, "lose", { in: "Second" });
	await page.reload();
	await page.waitForSelector("html[data-ready]");
	await expect(books(page)).toHaveCount(1);
	await expect(notice(page)).toContainText("Second could not be opened");
});

test("the chevron's menu opens and closes, and the last notebook's list opens upwards where there is no room below", async ({ page }) => {
	await start(page);
	const button = page.getByRole("button", { name: "Notebooks menu" });
	await button.click();
	await expect(page.getByRole("menuitem")).toHaveText(["", "", ""]); // three icons, no words
	await button.click();
	await expect(page.getByRole("menuitem")).toHaveCount(0);
	await button.click();
	await expect(page.getByRole("menuitem")).toHaveCount(3);
	await page.keyboard.press("Escape");
	await expect(button).toBeFocused();
	await another(page);
	await page.getByRole("separator", { name: "Height of Allotment" }).focus();
	for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowDown");
	await name(page, "Second").click();
	const list = (await page.getByRole("list", { name: "Notebooks" }).boundingBox())!;
	const nameAt = (await name(page, "Second").boundingBox())!;
	expect(list.y).toBeGreaterThanOrEqual(0);
	expect(list.y + list.height <= 800).toBe(true);
	expect(nameAt.y + nameAt.height).toBeLessThanOrEqual(800);
});

test("the chevron's menu is three icons: open a folder in the notebook's place, open another notebook, the favourites", async ({ page }) => {
	await start(page);
	const item = (n: string): Locator => page.getByRole("menuitem", { name: n, exact: true });
	const open = (): Promise<void> => page.getByRole("button", { name: "Notebooks menu" }).click();
	await open();
	const boxes = await Promise.all(["Open Notebook", "Open Second Notebook", "Favourite Notebooks"].map(async (n) => (await item(n).boundingBox())!));
	expect(new Set(boxes.map((b) => b.y)).size).toBe(1); // side by side, and touching
	expect([boxes[1].x - boxes[0].x, boxes[2].x - boxes[1].x]).toEqual([40, 40]);
	expect((await page.getByRole("menu").boundingBox())!.width).toBe(132); // no wider than they are
	await item("Favourite Notebooks").hover();
	await expect(page.getByRole("tooltip")).toHaveText("Favourite Notebooks");
	await item("Open Notebook").focus();
	await page.keyboard.press("ArrowRight");
	await expect(item("Open Second Notebook")).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("tooltip").filter({ hasText: "Open Second" })).toHaveCount(0); // it goes with the menu
	await pick(page, "Recipes", { "a.md": "a\n" });
	await menu(page, "Open Notebook");
	await expect(name(page, "Recipes")).toBeVisible();
	await expect(books(page)).toHaveCount(1);
	// With a favourite, opening another offers it, and the folder icon for any other folder.
	await favouriteOpen(page, "Recipes");
	await pick(page, "Second", { "b.md": "b\n" });
	await menu(page, "Open Second Notebook", "Open Notebook");
	await expect(books(page)).toHaveCount(2);
	// Being in a document is using its notebook: a folder opens in place of that one.
	await open();
	await expect(item("Open Notebook in Place of Second")).toBeVisible();
	await page.keyboard.press("Escape");
	await row(book(page, "Recipes"), "a.md").click();
	await row(book(page, "Second"), "b.md").focus();
	await text(main(page)).click();
	await open();
	await expect(item("Open Notebook in Place of Recipes")).toBeVisible();
	await page.keyboard.press("Escape");
	// The dialog adds the open ones that aren't favourites, and takes them off.
	await menu(page, "Favourite Notebooks");
	await dialog(page).getByRole("button", { name: "Remove Recipes from Favourites" }).click();
	await expect(dialog(page).getByRole("button", { name: "Add Recipes to Favourites" })).toBeVisible();
	await expect(dialog(page).getByRole("button", { name: "Add Second to Favourites" })).toBeVisible();
});

const rgb = (page: Page, purpose: string): Promise<string> =>
	page.evaluate((p) => {
		const d = document.body.appendChild(document.createElement("i"));
		d.style.color = `var(${p})`;
		const c = getComputedStyle(d).color;
		d.remove();
		return c;
	}, purpose);
const style = (at: Locator, what: string): Promise<string> => at.evaluate((e, w) => getComputedStyle(e).getPropertyValue(w), what);

test("the icons are hover icons: grey, then amber, with no block behind them; a row is blue", async ({ page }) => {
	await start(page);
	await favouriteOpen(page, "Allotment");
	const [grey, amber, blue] = [await rgb(page, "--purpose-text-muted"), await rgb(page, "--purpose-accent"), await rgb(page, "--purpose-row-chosen")];
	expect([amber, blue]).toEqual(["rgb(216, 187, 120)", "rgb(41, 73, 111)"]);
	const check = async (icon: Locator): Promise<void> => {
		await page.mouse.move(700, 700);
		await expect.poll(() => style(icon, "color")).toBe(grey);
		await icon.hover();
		await expect.poll(() => style(icon, "color")).toBe(amber);
		await expect.poll(() => style(icon, "background-color")).toBe("rgba(0, 0, 0, 0)");
	};
	await page.getByRole("button", { name: "Notebooks menu" }).click();
	await check(page.getByRole("menuitem", { name: "Open Notebook" }));
	await page.keyboard.press("Escape");
	await name(page, "Allotment").click();
	await check(action(page, "Open Notebook"));
	expect(await style(action(page, "Remove Allotment from Favourites"), "color")).toBe(amber); // on, so amber without the pointer
	expect(await style(listed(page).first(), "background-color")).toBe(blue);
	await page.keyboard.press("Escape");
	await menu(page, "Favourite Notebooks");
	expect(await style(dialog(page).getByRole("button", { name: "Remove Allotment from Favourites" }), "color")).toBe(amber);
	await dialog(page).getByRole("button", { name: "Remove Allotment from Favourites" }).click();
	await check(dialog(page).getByRole("button", { name: "Add Allotment to Favourites" }));
});

test("the words selected can be linked to a page, or made into one, which opens beside them", async ({ page }) => {
	await start(page, { files: { "notes/a.md": "Ask Jane about the cold frame.\n", "notes/seeds.md": "s\n", "b.md": "b\n" } });
	await row(page, "notes").click();
	await row(page, "a.md").click();
	const words = text(main(page)).locator(".cm-line").first();
	const choose = async (selected: string, item: string): Promise<void> => {
		await words.evaluate((line, w) => {
			const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
			for (let n = walk.nextNode(); n; n = walk.nextNode()) {
				const at = n.textContent!.indexOf(w);
				if (at >= 0) document.getSelection()!.setBaseAndExtent(n, at, n, at + w.length);
			}
		}, selected);
		await page.waitForTimeout(50); // the editor hears of the selection
		await page.keyboard.press("Shift+F10");
		await page.getByRole("menuitem", { name: item }).click();
	};
	const saved = (): Promise<unknown> => act(page, "read", { path: "notes/a.md" });
	await text(main(page)).focus();
	await choose("Jane", "New Page…");
	const box = page.getByRole("dialog", { name: "New Page" });
	await expect(box.getByRole("textbox")).toHaveValue("Jane");
	await box.getByRole("button", { name: "Create and link" }).click();
	await expect(box).toHaveCount(0);
	await expect(row(page, "Jane.md")).toHaveAttribute("aria-description", "Open in the secondary editor");
	await expect(text(main(page))).toBeFocused();
	await expect.poll(saved).toBe("Ask [Jane](Jane.md) about the cold frame.\n");
	expect(await act(page, "read", { path: "notes/Jane.md" })).toBe("");
	await choose("cold frame", "Link to Page…");
	const picker = page.getByRole("dialog", { name: "Link to Page" });
	await expect(picker.locator(".sf-picker-row")).toHaveText(["b", "Jane", "seeds"]);
	await picker.getByText("b", { exact: true }).click();
	await picker.getByRole("button", { name: "Choose" }).click();
	await expect.poll(saved).toBe("Ask [Jane](Jane.md) about the [cold frame](../b.md).\n");
	// A name that is taken is offered as a link instead.
	await choose("about", "New Page…");
	await box.getByRole("textbox").fill("Seeds");
	await page.keyboard.press("Enter");
	await page.getByRole("dialog", { name: "That page exists" }).getByRole("button", { name: "Link to it" }).click();
	await expect.poll(saved).toBe("Ask [Jane](Jane.md) [about](seeds.md) the [cold frame](../b.md).\n");
});

test("the editors have storyForge's right-click menu, with pages for its Codex and without its chapters, and no spelling marks", async ({ page }) => {
	await start(page, { files: { "a.md": "One two three.\n\nSee [the plan](plan.md) here.\n", "b.md": "beta\n" } });
	await row(page, "a.md").click();
	await openBeside(page, "b.md");
	for (const p of [main(page), secondary(page)]) expect(await text(p).evaluate((e) => (e as HTMLElement).spellcheck)).toBe(false);
	const items = page.locator(".sf-menu").first().locator(".sf-menu-label");
	const line = text(main(page)).locator(".cm-line");
	const choose = (n: string): Promise<void> => page.getByRole("menuitem", { name: n }).click();
	await line.first().click({ button: "right" });
	await expect(items).toHaveText(["Paste", "Select Paragraph", "Select All", "Find…", "Typewriter Scrolling", "Special Characters"]);
	await choose("Select Paragraph");
	await line.first().click({ button: "right", position: { x: 20, y: 10 } });
	await expect(items).toHaveText(["Cut", "Copy", "Paste", "Bold", "Italic", "Link to Page…", "New Page…"]);
	await expect(page.locator(".sf-menu-quiet")).toHaveText("3 words");
	await choose("Bold");
	await expect(line.first()).toHaveText("**One two three.**");
	await line.nth(2).getByText("the plan").click({ button: "right" });
	await expect(items).toHaveText(["Open Link", "Cut", "Copy", "Paste", "Remove Link"]);
	await choose("Remove Link");
	await expect(line.nth(2)).toHaveText("See the plan here.");
	// The secondary editor has no typewriter scrolling, as storyForge's Codex entry has none.
	await text(secondary(page)).click({ button: "right" });
	await expect(items).toHaveText(["Paste", "Select Paragraph", "Select All", "Find…", "Special Characters"]);
	await page.getByRole("menuitem", { name: "Special Characters" }).hover();
	await page.getByRole("menuitem", { name: "æ", exact: true }).click();
	await expect(text(secondary(page))).toContainText("æ");
	// Typewriter scrolling is remembered.
	await line.first().click({ button: "right" });
	await page.getByRole("menuitemcheckbox", { name: "Typewriter Scrolling" }).click();
	await expect(main(page).locator(".sf-typewriter")).toHaveCount(1);
	await expect(secondary(page).locator(".sf-typewriter")).toHaveCount(0);
	await expect.poll(() => act(page, "read", { path: "a.md" })).toContain("**One two three.**");
	await page.waitForTimeout(600); // KEEP_VIEW_AFTER_MS
	await page.reload();
	await expect(main(page).locator(".sf-typewriter")).toHaveCount(1);
});

test("a right-click in the list makes a new folder and a new page where it was made", async ({ page }) => {
	await start(page);
	const names = page.locator(".df-row-name");
	const box = (what: string): Locator => page.getByRole("textbox", { name: `Name of the new ${what}` });
	const make = async (at: Locator, what: "Folder" | "Page"): Promise<void> => {
		await at.click({ button: "right" });
		await page.getByRole("menuitem", { name: `New ${what}` }).click();
		await expect(box(what.toLowerCase())).toBeFocused();
	};
	await make(row(page, "README.md"), "Folder");
	await page.keyboard.type("Seeds");
	await page.keyboard.press("Enter");
	await expect(names).toHaveText(["archive", "notes", "plans", "Seeds", "README"]);
	await expect(row(page, "Seeds")).toBeFocused();
	// A page in it, which opens to write in.
	await make(row(page, "Seeds"), "Page");
	await page.keyboard.type("Beans: runner");
	await expect(page.getByRole("alert")).toContainText("can't contain");
	await page.keyboard.press("Enter");
	await expect(box("page")).toBeVisible();
	await box("page").fill("Beans.md");
	await page.keyboard.press("Enter");
	await expect(row(page, "Beans.md")).toHaveAttribute("aria-level", "2");
	await expect(text(main(page))).toBeFocused();
	await page.keyboard.type("Sow in May.");
	await expect.poll(() => act(page, "read", { path: "Seeds/Beans.md" })).toBe("Sow in May.");
	// A name that is taken is refused, whatever its capitals; Escape makes nothing.
	await make(row(page, "Beans.md"), "Page");
	await page.keyboard.type("beans");
	await expect(page.getByRole("alert")).toContainText("already a page");
	await act(page, "write", { path: "Later.md", text: "x" });
	await changed(page, "Later.md");
	await expect(row(page, "Later.md")).toBeVisible();
	await expect(box("page")).toBeFocused(); // the list was drawn again round it
	await expect(box("page")).toHaveValue("beans");
	await page.keyboard.press("Escape");
	await expect(box("page")).toHaveCount(0);
	// Below the list, at the top level; an empty folder made here is still there at the next start.
	await page.locator(".df-tree").click({ button: "right", position: { x: 60, y: 500 } });
	await page.getByRole("menuitem", { name: "New Folder" }).click();
	await page.keyboard.type("Tools");
	await page.keyboard.press("Enter");
	await expect(row(page, "Tools")).toBeVisible();
	await row(page, "Tools").click();
	await expect(page.locator(".df-folder-empty")).toHaveText("Empty");
	await page.waitForTimeout(600); // KEEP_VIEW_AFTER_MS
	await page.reload();
	await expect(row(page, "Tools")).toBeVisible();
});

test("links open: a document beside this one, a heading here, a web page in the browser", async ({ page }) => {
	await start(page, { files: { "a.md": "Start\n\n[the plan](plans/My%20plan.md)\n\n[down](#far-below) and [gone](gone.md)\n\nhttps://example.com/x\n\n[named][site]\n\n[site]: https://example.com/y\n\n" + "line\n\n".repeat(80) + "## Far below\n", "plans/My plan.md": "The plan.\n" } });
	await row(page, "a.md").click();
	const at = (t: string): Locator => text(main(page)).getByText(t, { exact: true });
	await expect(at("gone")).toHaveClass(/sf-link-muted/);
	await at("the plan").click({ modifiers: ["ControlOrMeta"] });
	await expect(text(secondary(page))).toHaveText("The plan.");
	await at("https://example.com/x").click({ modifiers: ["ControlOrMeta"] });
	await expect.poll(() => called(page, "open_web_link")).toBe(1);
	await at("named").click({ modifiers: ["ControlOrMeta"] });
	await expect.poll(() => called(page, "open_web_link")).toBe(2);
	await at("gone").click({ modifiers: ["ControlOrMeta"] });
	await at("down").click({ modifiers: ["ControlOrMeta"] });
	await expect(text(main(page)).getByText("Far below", { exact: true })).toBeInViewport();
	expect(await called(page, "open_web_link")).toBe(2);
});

const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("a table is a grid until it is clicked, a box ticks with a click, and a picture shows", async ({ page }) => {
	const table = "| Crop | Sown |\n| :--- | ---: |\n| **Peas** | 40 |\n| Kale |  |";
	const before = `Top\n\n${table}\n\n- [ ] dig\n- [x] rest\n\n![a bed](pics/bed.png)\n\n![lost](pics/lost.png) ![web](https://a.b/c.png)\n\nEnd\n`;
	await start(page, { files: { "a.md": before } });
	await act(page, "write", { path: "pics/bed.png", base64: PIXEL });
	await row(page, "a.md").click();
	const grid = main(page).locator(".sf-table");
	await expect(grid.locator("th")).toHaveText(["Crop", "Sown"]);
	await expect(grid.locator("td")).toHaveText(["Peas", "40", "Kale", ""]);
	await expect(grid.locator("td .sf-strong")).toHaveText("Peas");
	expect(await style(grid.locator("td").nth(1), "text-align")).toBe("right");
	const picture = main(page).getByRole("img", { name: "a bed" });
	await expect.poll(() => picture.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(1);
	await expect(main(page).locator(".sf-image--missing")).toHaveText(["lost (there is no such picture)", "web (pictures on the web aren't loaded)"]);
	// A click ticks, leaves the caret where it was, and is one undo.
	const boxes = main(page).getByRole("checkbox");
	await boxes.first().click();
	await expect(boxes.first()).toBeChecked();
	await expect.poll(() => act(page, "read", { path: "a.md" })).toBe(before.replace("[ ]", "[x]"));
	await boxes.nth(1).click();
	await expect(boxes.nth(1)).not.toBeChecked();
	// In the table, its text shows; out of it again, the grid.
	await grid.locator("td").nth(1).click();
	await expect(grid).toHaveCount(0);
	await page.keyboard.type("1");
	await expect(text(main(page)).locator(".cm-line", { hasText: "Peas" })).toHaveText("| **Peas** | 140 |");
	await page.keyboard.press("ControlOrMeta+Home");
	await expect(grid.locator("td").nth(1)).toHaveText("140");
	// The arrow keys go into it, not past it.
	await page.keyboard.press("ArrowDown");
	await page.keyboard.press("ArrowDown");
	await expect(grid).toHaveCount(0);
	await page.keyboard.press("ArrowUp");
	await expect(grid).toHaveCount(1);
});

test("Help, Formatting Guide shows every mark at work, and can't be changed", async ({ page }) => {
	await start(page);
	await emit(page, "menu", "formatting-guide");
	await emit(page, "menu", "formatting-guide");
	const guide = page.getByRole("dialog", { name: "Formatting Guide" });
	await expect(guide).toHaveCount(1);
	await expect(guide.getByText("Formatting Guide", { exact: true })).toBeVisible();
	const seen = new Set<string>();
	const wanted = ["sf-heading-3", "sf-strong", "sf-em", "sf-strike", "sf-sub", "sf-sup", "sf-ins", "sf-kbd", "sf-glyph-bullet", "sf-glyph-task-open", "sf-glyph-task-done", "sf-link", "sf-quote-2", "sf-alert-note", "sf-alert-tip", "sf-alert-important", "sf-alert-warning", "sf-alert-caution", "sf-code", "sf-codeblock", "sf-table", "sf-hr", "sf-footnote-ref", "sf-footnote-def", "sf-comment"];
	const scroller = guide.locator(".cm-scroller");
	for (let y = 0; y < 30 && seen.size < wanted.length; y++) {
		for (const w of await scroller.evaluate((s, list) => list.filter((c) => s.querySelector(`.${c}`)), wanted)) seen.add(w);
		await scroller.evaluate((s) => s.scrollBy(0, 350));
		await page.waitForTimeout(60);
	}
	expect(wanted.filter((w) => !seen.has(w))).toEqual([]);
	await page.keyboard.press("Escape");
	await expect(guide).toHaveCount(0);
});
