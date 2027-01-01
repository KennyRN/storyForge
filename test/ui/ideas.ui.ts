import { expect, test, type Page } from "@playwright/test";
import { openPreview, shot } from "./helpers";

/** Ideas (docs/ideas.md): its card, where the ideas are kept, and its own screen. */
const FILES = {
	"Dragons/Ember.md": "A dragon who is afraid of fire.\n",
	"Dragons/The egg market.md": "# The egg market\n\nEvery spring the harbour sells eggs nobody will admit are **dragon** eggs.\n\n- Who buys them?\n- Who *hatches* them?\n",
	"Dragons/Places/Ash Harbour.md": "Grey sand, black boats.\n",
	"Ghost ships/The last bell.md": "A bell rings on a ship that sank.\n",
	"Loose ends/": "",
	"not in a folder.md": "x",
};
const card = (page: Page) => page.locator(".sf-ideas-card");
const location = (page: Page) => page.locator(".sf-ideas-location");
const main = (page: Page) => page.locator(".df-panel--main");
const row = (page: Page, name: string) => page.getByRole("treeitem", { name, exact: true });

async function ready(page: Page, options: { files?: Record<string, string>; folder?: string; pick?: boolean } = { files: FILES }): Promise<void> {
	await openPreview(page);
	await page.evaluate((o) => window.__preview.setIdeas(o), options);
	await page.evaluate(() => window.__app.touch("recent"));
}
async function openDragons(page: Page): Promise<void> {
	await ready(page);
	await page.getByRole("button", { name: "Ideas", exact: true }).click();
	await page.getByRole("option", { name: "Dragons" }).click();
	await expect(page.locator(".sf-ideas-title")).toHaveText("Dragons");
}

test("the first time, the card asks where to keep ideas; cancelling opens nothing", async ({ page }) => {
	await openPreview(page);
	await expect(location(page)).toHaveText("Choose a Folder…");
	await page.evaluate(() => window.__app.openIdeas()); // the picker is cancelled
	await expect(card(page)).toBeVisible();
	await page.evaluate(() => window.__preview.setIdeas({ pick: true, folder: "My Ideas" }));
	await page.getByRole("button", { name: "Ideas", exact: true }).click();
	await expect(page.getByText("There are no folders here yet.")).toBeVisible();
	await page.getByRole("button", { name: "New Folder" }).click();
	await page.getByRole("textbox", { name: "New Folder" }).fill("Dragons");
	await page.keyboard.press("Enter");
	await expect(page.locator(".sf-ideas-title")).toHaveText("Dragons");
	await page.getByRole("button", { name: "New Idea" }).click();
	await page.getByRole("textbox", { name: "New Idea" }).fill("Ember");
	await page.keyboard.press("Enter");
	await expect(main(page).locator(".df-panel-name")).toHaveText("Ember");
	await main(page).locator(".cm-content").click();
	await page.keyboard.type("Afraid of fire.");
	await expect.poll(() => page.evaluate(() => window.__preview.ideasFile("Dragons/Ember.md"))).toBe("Afraid of fire.");
	// Back on the start screen the card says where they are, and a second visit opens the same folder and idea.
	await page.getByRole("button", { name: "Back to Projects" }).click();
	await expect(location(page)).toContainText("My Ideas");
	await page.getByRole("button", { name: "Ideas", exact: true }).click();
	await expect(main(page).locator(".cm-content")).toHaveText("Afraid of fire.");
});

test("clicking the location changes it, moves nothing, and says so", async ({ page }) => {
	await ready(page);
	await shot(page, "ideas-1-start");
	await page.evaluate(() => window.__app.changeIdeasLocation()); // the picker is cancelled
	await expect(page.locator(".sf-notice")).toHaveCount(0);
	await page.evaluate(() => window.__preview.setIdeas({ pick: true, folder: "Elsewhere" }));
	await location(page).click();
	await expect(location(page)).toContainText("Elsewhere");
	await expect(page.locator(".sf-notice")).toContainText("Nothing was moved");
	await expect(card(page)).toBeVisible(); // it didn't open Ideas
});

test("the folder list shows only the top-level folders, and the tree the ideas in the open one", async ({ page }) => {
	await ready(page);
	await page.getByRole("button", { name: "Ideas", exact: true }).click();
	await expect(page.getByRole("option")).toHaveText(["Dragons", "Ghost ships", "Loose ends"]);
	await shot(page, "ideas-2-folders");
	await page.getByRole("option", { name: "Dragons" }).click();
	await expect(page.getByRole("treeitem")).toHaveText(["Places", "Ember", "The egg market"]);
	await row(page, "The egg market").click();
	await row(page, "Ember").click({ button: "right" });
	await page.getByRole("menuitem", { name: "Open in Secondary Editor" }).click();
	await expect(page.locator(".df-panel--secondary .df-panel-name")).toHaveText("Ember");
	await shot(page, "ideas-3-open");
	await page.getByRole("button", { name: "Open Folder" }).click();
	await expect(page.getByRole("option", { selected: true })).toHaveText("Dragons");
	await page.getByRole("option", { name: "Ghost ships" }).click();
	await expect(page.getByRole("treeitem")).toHaveText(["The last bell"]);
	await expect(main(page).locator(".df-empty")).toBeVisible();
});

test("a name in use or not allowed is refused in words, and nothing is overwritten", async ({ page }) => {
	await openDragons(page);
	await page.getByRole("button", { name: "New Idea" }).click();
	const box = page.getByRole("textbox", { name: "New Idea" });
	for (const [name, why] of [["ember", "already used"], ["a/b", "can’t have /"], ["a:b", "Windows"], [".x", "dot"]]) {
		await box.fill(name);
		await page.keyboard.press("Enter");
		await expect(page.locator(".sf-rename-problem")).toContainText(why);
	}
	await page.keyboard.press("Escape");
	await expect(box).toHaveCount(0);
	expect(await page.evaluate(() => window.__preview.ideasFile("Dragons/Ember.md"))).toBe("A dragon who is afraid of fire.\n");
});

test("undo and find come from the menus, and a change made outside is taken in", async ({ page }) => {
	await openDragons(page);
	await row(page, "Ember").click();
	const text = main(page).locator(".cm-content");
	await expect(text).toHaveText(/afraid of fire/);
	await text.click();
	await page.keyboard.type("Zz");
	await page.evaluate(() => window.__preview.emit("menu", "undo"));
	await expect(text).not.toContainText("Zz");
	await page.evaluate(() => window.__preview.emit("menu", "find"));
	await expect(main(page).locator(".cm-search")).toBeVisible();
	expect((await page.evaluate(() => window.__preview.menuStates.at(-1)))!.find).toBe(true);
	await page.evaluate(async () => {
		await window.__preview.ideasFile("Dragons/Ember.md", "Changed elsewhere.\n");
		window.__preview.emit("ideas-batch", { paths: ["Ember.md"], rescan: false });
	});
	await expect(text).toHaveText(/Changed elsewhere/);
});

test("opening a project or quitting saves the idea first", async ({ page }) => {
	await openDragons(page);
	await row(page, "Ember").click();
	await main(page).locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.type("Kept by opening.");
	await page.evaluate(() => window.__preview.emit("menu", "recent:0"));
	await page.waitForFunction(() => !!window.__app.editors);
	expect(await page.evaluate(() => window.__preview.ideasFile("Dragons/Ember.md"))).toBe("Kept by opening.\n");
	await page.evaluate(() => window.__preview.emit("menu", "close-project"));
	await page.getByRole("button", { name: "Ideas", exact: true }).click();
	await expect(main(page).locator(".cm-content")).toHaveText("Kept by opening.");
	await main(page).locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.type("Kept by quitting.");
	await page.evaluate(() => window.__preview.emit("close-requested"));
	await expect.poll(() => page.evaluate(() => window.__preview.ideasFile("Dragons/Ember.md"))).toBe("Kept by quitting.\n");
});

test("a location that has gone says so, and can still be changed", async ({ page }) => {
	await openPreview(page);
	await page.evaluate(() => window.__preview.setIdeas({ folder: "Gone" }));
	await page.route("**/__host/invoke", async (route) => {
		const body = route.request().postDataJSON() as { cmd: string };
		if (body.cmd !== "ideas_location") return route.continue();
		await route.fulfill({ json: { ok: { root: "/Volumes/Away/Ideas", display: "/Volumes/Away/Ideas", found: false } } });
	});
	await page.evaluate(() => window.__app.touch("recent"));
	await expect(card(page)).toContainText("Not found");
	await page.locator(".sf-ideas-open").click({ force: true });
	await expect(card(page)).toBeVisible();
	await expect(location(page)).toBeEnabled();
});
