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
	await page.getByRole("menuitem", { name: "Open in secondary editor" }).click();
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
	await page.getByRole("button", { name: "Open Folder…" }).click();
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

const books = (page: Page): Locator => page.locator(".df-notebook");
const book = (page: Page, notebook: string): Locator => page.getByRole("region", { name: notebook, exact: true });
const pick = (page: Page, notebook: string, files: Record<string, string>): Promise<unknown> => act(page, "pick", { name: notebook, files });
const menu = async (page: Page, ...items: string[]): Promise<void> => {
	await page.getByRole("button", { name: "Notebooks menu" }).click();
	for (const i of items) await page.getByRole("menuitem", { name: i, exact: true }).last().click(); // the submenu's, where both have it
};
/** Opens a second notebook below the first. */
const another = async (page: Page, notebook = "Second"): Promise<void> => {
	await pick(page, notebook, { "README.md": `# ${notebook}\n`, "b.md": "beta\n" });
	await menu(page, "Open Another Notebook", "Open Folder…");
	await expect(name(page, notebook)).toBeVisible();
};
const listed = (page: Page): Locator => page.getByRole("list", { name: "Notebooks" }).getByRole("button");

test("the notebook's name opens the list of pinned notebooks; choosing one puts it in this one's place", async ({ page }) => {
	await start(page);
	await name(page, "Allotment").click();
	await expect(listed(page)).toHaveText(["Open Folder…"]);
	await page.keyboard.press("Escape");
	await menu(page, "Pin This Notebook");
	await pick(page, "Second", { "b.md": "beta\n" });
	await name(page, "Allotment").click();
	await expect(listed(page)).toHaveText(["Allotment", "Open Folder…"]);
	await listed(page).getByText("Open Folder…").click();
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
	await page.getByRole("menuitem", { name: "Open in secondary editor" }).click();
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
	await page.getByRole("menuitem", { name: "Open in secondary editor" }).click();
	await expect(text(secondary(page))).toBeFocused();
	await page.keyboard.type("Kept. ");
	await name(page, "Second").click();
	await listed(page).getByText("Close Notebook").click();
	await expect(books(page)).toHaveCount(1);
	await expect(secondary(page)).toBeEmpty();
	await expect(text(main(page))).toContainText("Allotment handbook");
	await name(page, "Allotment").click();
	await expect(listed(page).getByText("Close Notebook")).toHaveCount(0);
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
	const tree = book(page, "Allotment").getByRole("tree");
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

test("the pinned notebooks' names are the app's own, and show everywhere; each says where it is", async ({ page }) => {
	await start(page);
	await menu(page, "Pin This Notebook");
	await expect.poll(() => answered(page, "pin_notebook")).toBe(1);
	await pick(page, "Work", { "w.md": "work\n" });
	await menu(page, "Pinned Notebooks…");
	const dialog = page.getByRole("dialog", { name: "Pinned Notebooks" });
	await dialog.getByRole("button", { name: "Pin a Folder…" }).click();
	await expect(dialog.locator(".df-pinned-place")).toHaveText([/^~\/\d+\/Allotment$/, /^~\/\d+\/Work$/]);
	await dialog.getByRole("textbox", { name: "Name of Allotment" }).fill("The plot");
	await dialog.getByRole("button", { name: "Done" }).click(); // leaving the box keeps the name
	await expect(name(page, "The plot")).toBeVisible();
	await expect(dialog).toHaveCount(0);
	// A pinned one opens as another notebook; one that is open can't be chosen again.
	await page.getByRole("button", { name: "Notebooks menu" }).click();
	await page.getByRole("menuitem", { name: "Open Another Notebook" }).click();
	await expect(page.getByRole("menuitem", { name: "The plot" })).toHaveAttribute("aria-disabled", "true");
	await page.getByRole("menuitem", { name: "Work" }).click();
	await expect(books(page)).toHaveCount(2);
	await menu(page, "Pinned Notebooks…");
	// Cleared, the folder's own name is back. Unpinned, the notebook stays open.
	await dialog.getByRole("textbox", { name: "Name of Allotment" }).fill("");
	await page.keyboard.press("Enter");
	await expect(dialog.getByRole("textbox", { name: "Name of Allotment" })).toHaveValue("Allotment");
	await dialog.getByRole("button", { name: "Unpin Work" }).click();
	await expect(dialog.locator(".df-pinned-row")).toHaveCount(1);
	await page.keyboard.press("Escape");
	await expect(books(page)).toHaveCount(2);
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
	await expect(page.getByRole("menuitem")).toHaveText(["", "", /Open Another Notebook/, /Pinned Notebooks…/]); // two icons, then two in words
	await button.click();
	await expect(page.getByRole("menuitem")).toHaveCount(0);
	await button.click();
	await expect(page.getByRole("menuitem")).toHaveCount(4);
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

test("the chevron's menu opens a folder in the notebook's place, and pins and unpins it; with several open it means the one last used", async ({ page }) => {
	await start(page);
	const item = (n: string): Locator => page.getByRole("menuitem", { name: n, exact: true });
	const open = (): Promise<void> => page.getByRole("button", { name: "Notebooks menu" }).click();
	await open();
	const [folder, pin] = [(await item("Open Folder…").boundingBox())!, (await item("Pin This Notebook").boundingBox())!];
	expect(pin.y).toBe(folder.y); // side by side
	expect((await item("Open Folder…").locator("svg").boundingBox())!.width).toBe(24);
	await item("Pin This Notebook").hover();
	await expect(page.getByRole("tooltip")).toHaveText("Pin This Notebook");
	await item("Open Folder…").focus();
	await page.keyboard.press("ArrowRight");
	await expect(item("Pin This Notebook")).toBeFocused();
	await item("Pin This Notebook").click();
	await expect.poll(() => answered(page, "pin_notebook")).toBe(1);
	await expect(page.getByRole("tooltip").filter({ hasText: "Pin" })).toHaveCount(0); // it goes with the menu
	await open();
	await item("Unpin This Notebook").click();
	await expect.poll(() => answered(page, "unpin_notebook")).toBe(1);
	await open();
	await expect(item("Pin This Notebook")).toBeVisible();
	await page.keyboard.press("Escape");
	await pick(page, "Recipes", { "a.md": "a\n" });
	await menu(page, "Open Folder…");
	await expect(name(page, "Recipes")).toBeVisible();
	await expect(books(page)).toHaveCount(1);
	await another(page);
	await open();
	await expect(item("Pin Second")).toBeVisible();
	await page.keyboard.press("Escape");
	// Being in a document is using its notebook.
	await row(book(page, "Recipes"), "a.md").click();
	await row(book(page, "Second"), "b.md").focus();
	await text(main(page)).click();
	await open();
	await item("Pin Recipes").click();
	await name(page, "Second").click();
	await expect(listed(page)).toHaveText(["Recipes", "Open Folder…", "Close Notebook"]);
});
