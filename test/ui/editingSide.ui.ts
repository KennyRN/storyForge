import { expect, test, type Page } from "@playwright/test";
import { DOC_END, openPreview, shot } from "./helpers";

const CH1 = "_story-library/aaa/ch-a1.md";
const PROSE = [
	"# The Harbour",
	"",
	"The lantern swung on its hook, and the lantern light ran quietly along the wet boards. Jane saw the the boat before she heard it, and just stood there, very still.",
	"",
	`“You came,” said Sam. He could see ${Array.from({ length: 12 }, () => "past her to where").join(" and ")}.`,
	"",
	...Array.from({ length: 30 }, (_, i) => `Filling paragraph ${i + 1} keeps the page long enough to scroll.\n`),
	"At the last she suddenly laughed.",
	"",
	"He walked threw the gate and opens the door, and definately had went to far. The lamp was lit by Jane. “He waits,” she said.",
].join("\n");

async function openEditing(page: Page, prose = PROSE, starts = "The lantern swung"): Promise<void> {
	await openPreview(page);
	const file = await page.evaluate((p) => window.__preview.read(p), CH1);
	const front = /^---\n[\s\S]*?\n---\n/.exec(file ?? "")?.[0] ?? "";
	await page.evaluate((a) => window.__preview.touch(a[0], a[1]), [CH1, front + prose]);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
	await expect(page.locator(".sf-slot--centre .cm-content")).toContainText(starts);
	await go(page, "Editing");
}
async function go(page: Page, name: string): Promise<void> {
	await page.getByRole("button", { name: "Navigate" }).click();
	await page.getByRole("menuitem", { name, exact: true }).click();
}
const tools = (page: Page) => page.getByRole("region", { name: "Editing tools" });
const tool = (page: Page, name: string) => tools(page).getByRole("button", { name: new RegExp(`^${name}`) });
const STYLE = ["Long sentences", "Sentence openings", "Passive sentences", "Repeated words", "Filler words", "Filter words", "Adverbs", "Wordy phrases", "Clichés"];
/** Opens a tool, by way of Style for the ones kept there. */
async function openTool(page: Page, name: string): Promise<void> {
	if (STYLE.includes(name) && (await tool(page, "Style").getAttribute("aria-expanded")) === "false") await tool(page, "Style").click();
	await tool(page, name).click();
}
const row = (page: Page, name: string) => page.locator(".sf-codex-tree [data-key]").filter({ hasText: name }).first();
const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;
const selected = (page: Page) => page.evaluate(() => getSelection()!.toString());

test.describe("the editing side", () => {
	test("is storytelling's layout with the tools in the context panel, and nothing moves between the two", async ({ page }) => {
		await openEditing(page);
		await expect(page.getByRole("navigation", { name: "Editing" })).toBeVisible();
		await expect(page.getByRole("tree", { name: "Codex" })).toBeVisible();
		await expect(page.locator(".sf-slot--centre")).not.toHaveAttribute("inert");
		await expect(tools(page).locator(".sf-editing-name:visible")).toHaveText(["Spelling", "Grammar", "Tenses", "Homophones", "Style"]);
		await shot(page, "editing-side");
		const [left, centre, card, scores] = [await box(page, ".sf-left"), await box(page, ".sf-slot--centre"), await box(page, ".sf-editing-card"), await box(page, ".sf-score-card")];
		expect(card.y).toBeCloseTo(centre.y, 0);
		expect(scores.y - (card.y + card.height)).toBeCloseTo(28, 0);
		expect(scores.y + scores.height).toBeCloseTo(centre.y + centre.height, 0);
		await go(page, "Storytelling");
		await expect(tools(page)).toBeHidden();
		expect(await box(page, ".sf-left")).toEqual(left);
		expect(await box(page, ".sf-slot--centre")).toEqual(centre);
	});

	test("a Codex entry opens under the Codex list, three tenths to seven, and the tools and scores keep their panel", async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 620 }); // short enough that the list scrolls
		await openEditing(page);
		const list = page.locator(".sf-left .sf-codex-tree");
		const right = async () => [await box(page, ".sf-editing-card"), await box(page, ".sf-score-card")];
		const [panel, full] = [await right(), await box(page, ".sf-left .sf-codex-tree")];
		const entry = page.locator(".sf-left .sf-lore-host .cm-content");
		const fromTop = (name: string) => row(page, name).evaluate((r) => r.getBoundingClientRect().top - r.closest(".sf-codex-tree")!.getBoundingClientRect().top);
		const atEnd = () => list.evaluate((t) => t.scrollTop + t.clientHeight >= t.scrollHeight - 1);

		await row(page, "Jane").click();
		await expect(entry).toBeVisible();
		const [short, card] = [await box(page, ".sf-left .sf-codex-tree"), await box(page, ".sf-left .sf-lore-host .sf-editor-pane")];
		expect(card.y - (short.y + short.height)).toBeCloseTo(28, 0);
		expect(card.y + card.height).toBeCloseTo(full.y + full.height, 0);
		expect(short.height / (short.height + card.height)).toBeGreaterThan(0.25);
		expect(short.height / (short.height + card.height)).toBeLessThan(0.35);
		expect(Math.abs((await fromTop("Jane")) - 6) < 1.5 || (await atEnd())).toBe(true);
		await expect(row(page, "Jane")).toBeInViewport();
		await expect(row(page, "Jane")).toHaveClass(/is-active/);
		expect(await right()).toEqual(panel);
		await shot(page, "editing-side-entry");

		// In storytelling the same open note is in the context panel, and it comes back.
		await go(page, "Storytelling");
		await expect(page.locator(".sf-slot--lore .sf-lore-host .cm-content")).toBeVisible();
		expect(await box(page, ".sf-left .sf-codex-tree")).toEqual(full);
		await page.evaluate(() => window.__app.showSide("storyforge"));
		await expect(page.locator(".sf-lore-host")).toBeHidden();
		await page.evaluate(() => window.__app.showSide("editing"));
		await expect(entry).toBeVisible();

		await row(page, "Jane").click(); // the same entry again closes it
		await expect(page.locator(".sf-lore-host .cm-content")).toHaveCount(0);
		expect(await box(page, ".sf-left .sf-codex-tree")).toEqual(full);
	});

	test("closing a Codex entry puts the list back where it was scrolled to, also after swapping to another", async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 420 });
		await openEditing(page);
		for (let i = 1; i <= 9; i++) {
			await page.evaluate((p) => window.__preview.touch(p, "---\nformat-version: 1\n---\nInvented.\n"), `Codex/Extra ${i}.md`);
			await page.evaluate((p) => window.__preview.emit("watch-batch", { paths: [p], rescan: false }), `Codex/Extra ${i}.md`);
		}
		await expect(row(page, "Extra 9")).toBeAttached();
		const list = page.locator(".sf-left .sf-codex-tree");
		const scroll = () => list.evaluate((t) => t.scrollTop);
		const fromTop = (name: string) => row(page, name).evaluate((r) => r.getBoundingClientRect().top - r.closest(".sf-codex-tree")!.getBoundingClientRect().top);
		const active = page.locator(".sf-left .sf-codex-tree .is-active");
		await list.evaluate((t) => (t.scrollTop = 20));
		expect(await scroll()).toBe(20);
		// dispatched, so that nothing but the app scrolls the list
		const press = (name: string) => row(page, name).evaluate((r) => { const c = r.getBoundingClientRect(); const o = { bubbles: true, button: 0, pointerId: 1, clientX: c.left + 9, clientY: c.top + 9 }; r.dispatchEvent(new PointerEvent("pointerdown", o)); r.dispatchEvent(new PointerEvent("pointerup", o)); r.dispatchEvent(new MouseEvent("click", o)); });
		for (const name of ["Extra 2", "Extra 4"]) {
			await press(name);
			await expect(active).toHaveText(name);
			await expect.poll(() => fromTop(name)).toBeCloseTo(6, 0);
		}
		await press("Extra 4");
		await expect(active).toHaveCount(0);
		await expect.poll(scroll).toBe(20);
	});

	test("a tool marks its finds in the chapter; choosing one selects it there; one tool is open at a time", async ({ page }) => {
		await openEditing(page);
		await expect(page.locator(".sf-edit-mark")).toHaveCount(0);
		await openTool(page, "Adverbs");
		await expect(page.locator(".sf-edit-mark")).toHaveText(["quietly"]) /* the others are out of sight, so not drawn */;
		await openTool(page, "Filler words");
		await expect(tool(page, "Adverbs")).toHaveAttribute("aria-expanded", "false");
		await expect(tools(page).locator(".sf-editing-find strong")).toHaveText(["just", "very", "suddenly"]);
		await tools(page).locator(".sf-editing-find").last().click();
		expect(await selected(page)).toBe("suddenly");
		await expect(page.locator(".sf-edit-mark", { hasText: "suddenly" })).toBeInViewport();
		// One colour for the tool's row, its finds in the panel and its marks in the chapter.
		const colour = (sel: string, prop: string) => page.locator(sel).first().evaluate((n, p) => getComputedStyle(n).getPropertyValue(p), prop);
		const own = new Set<string>();
		for (const name of ["Homophones", "Filler words"]) {
			await openTool(page, name);
			await page.mouse.move(600, 790);
			const row = await colour(".sf-editing-card > .sf-editing-tool.is-active", "background-color");
			expect(await colour(".sf-editing-find strong", "color")).toBe(row);
			expect(await colour(".sf-edit-mark", "color")).toBe(row);
			expect(await colour(".sf-edit-mark", "text-decoration-color")).toBe(row);
			own.add(row);
		}
		expect(own.size).toBe(2);
		await shot(page, "editing-side-style");
		// Closing the open check leaves Style open with nothing marked; closing Style puts its checks away.
		await tool(page, "Filler words").click();
		await expect(page.locator(".sf-edit-mark")).toHaveCount(0);
		await expect(tool(page, "Adverbs")).toBeVisible();
		await tool(page, "Style").click();
		await expect(tool(page, "Adverbs")).toBeHidden();
		await openTool(page, "Filler words");
		await expect(page.locator(".sf-edit-mark")).not.toHaveCount(0);
		await go(page, "Storytelling");
		await expect(page.locator(".sf-edit-mark")).toHaveCount(0);
	});

	test("the chapter's score is always there; Style gives the average lengths, shows the longest, and follows the typing", async ({ page }) => {
		await openEditing(page);
		const scores = page.getByRole("region", { name: "Chapter scores" });
		await expect(scores).toContainText(/Reading Ease\d+, [a-zA-Z ]+/);
		await expect(scores.locator(".sf-score-name")).toHaveText(["Reading Ease"]);
		// The lengths are in Style, with the sentence checks first and Depth Check last.
		await tool(page, "Style").click();
		await expect(tools(page).locator(".sf-editing-group .sf-editing-name")).toHaveText(["Show Longest Sentence", ...STYLE.slice(0, 3), "Show Longest Paragraph", ...STYLE.slice(3), "Depth Check"]);
		await expect(tools(page).locator(".sf-editing-group-name")).toHaveText([/^Sentencesaverage \d+ words$/, /^Paragraphsaverage \d+ words$/, "Words", "Phrases"]);
		await shot(page, "editing-side-groups");
		await scores.locator(".sf-score").first().hover();
		await expect(page.getByRole("tooltip")).toContainText("Rough reading age");
		await tool(page, "Show Longest Paragraph").click();
		expect(await selected(page)).toMatch(/^“You came,”/);
		await tool(page, "Show Longest Sentence").click();
		expect(await selected(page)).toMatch(/^He could see past her/);
		// They follow the typing: a new longest paragraph.
		await page.evaluate(() => window.__app.editors!.focus("centre"));
		await page.keyboard.press(DOC_END);
		await page.keyboard.type(` On${" on".repeat(69)}.`);
		await expect(tool(page, "Show Longest Paragraph")).toContainText(/9\d$/);
		await go(page, "Storytelling");
		await expect(scores).toBeHidden();
	});

	test("Depth Check runs when asked: a map, what is worth a look, the opening's senses, and lists that are marked one at a time", async ({ page }) => {
		const plain = (n: number) => Array.from({ length: n }, () => "Then he went on with it, as he had before.").join(" ");
		const opening = `John ran to the barn. ${plain(3)} She saw the red door, and it was too bright. ${plain(3)} The air smelled of tar.\n\n${Array.from({ length: 11 }, () => `He pulled the cold rope. ${plain(3)}`).join(" ")}`;
		const tail = (n: number) => Array.from({ length: n }, () => `${plain(8)} He gripped the damp rail.`).join("\n\n");
		await openEditing(page, `# The Barn\n\n${opening}\n\n${tail(8)}\n\nThe tallow was rancid. The walls were smoky and brown. The floor was slick and grey.\n\n${tail(3)}\n`, "John ran");
		const depth = page.getByRole("region", { name: "Depth Check" });
		const before = await box(page, ".sf-score-card");
		await tool(page, "Style").click();
		await expect(depth).toBeHidden(); // never by itself
		await tools(page).getByRole("button", { name: /^Depth Check/ }).click();
		await expect(depth.getByRole("img")).toHaveAccessibleName(/Sense words through the chapter: \d+ in \d+ words/);
		const flag = depth.locator(".sf-depth-flag");
		await expect(flag).toHaveText([/^A stretch of description, about .* through\. New since the opening: .*“rancid”/]);
		await expect(depth.getByRole("row", { name: /^Smell/ })).toHaveText(/^Smell1\d?0$/);
		await expect(depth.getByRole("img")).toBeInViewport(); // brought into sight, though its row is the last
		await shot(page, "depth-check");
		await flag.click();
		expect(await selected(page)).toMatch(/^The tallow was rancid\. .* slick and grey/);

		await depth.getByRole("button", { name: /^Bare nouns/ }).click();
		await expect(page.locator(".sf-edit-mark")).toHaveCount(0); // it is out of sight, so not drawn
		await depth.locator(".sf-editing-find:not(.sf-depth-flag)").click();
		expect(await selected(page)).toBe("barn");
		await expect(page.locator('.sf-edit-mark[data-edit-tool="depth"]')).toHaveText(["barn"]);
		await depth.getByRole("button", { name: /^Neutral details/ }).click();
		await expect(depth).toContainText("What does Jane think of each?");
		await shot(page, "depth-check-neutral");
		// A tool above puts the list away, and the list puts the tool away.
		await openTool(page, "Adverbs");
		await expect(depth.getByRole("button", { name: /^Neutral details/ })).toHaveAttribute("aria-expanded", "false");
		await depth.getByRole("button", { name: /^Filter words/ }).click();
		await expect(tool(page, "Adverbs")).toHaveAttribute("aria-expanded", "false");
		await expect(page.locator(".sf-edit-mark")).toHaveText(["saw"]);

		// Closing Style takes the marks with it, and what was found is there when it opens again.
		await tool(page, "Style").click();
		await expect(page.locator(".sf-edit-mark")).toHaveCount(0);
		await expect(depth).toBeHidden();
		await tool(page, "Style").click();
		await depth.getByRole("button", { name: /^Filter words/ }).click();

		// Dismissed, it stays away through an edit elsewhere and another run.
		await depth.getByRole("button", { name: "Dismiss “saw”" }).click();
		await flag.locator("xpath=..").getByRole("button", { name: "Dismiss this stretch" }).click();
		await expect(flag).toHaveCount(0);
		await page.evaluate(() => window.__app.editors!.focus("centre"));
		await page.keyboard.press(DOC_END);
		await page.keyboard.type(" He slept.");
		await expect(depth).toContainText("The chapter has changed since.");
		await depth.getByRole("button", { name: "Check Again" }).click();
		await expect(depth).not.toContainText("The chapter has changed since.");
		await expect(flag).toHaveCount(0);
		await expect(depth.getByRole("button", { name: /^Filter words/ })).toHaveText("Filter words0");
		await tools(page).getByRole("button", { name: /^Depth Check/ }).click();
		await expect(depth).toBeHidden();
		await expect(page.locator(".sf-edit-mark")).toHaveCount(0);
		expect(await box(page, ".sf-score-card")).toEqual(before);
	});

	test("the helper's tools: spelling, grammar, tenses, homophones and passives, each with what to know about it", async ({ page }) => {
		await openEditing(page);
		await expect(tool(page, "Spelling")).toContainText("1", { timeout: 20_000 });
		const open = async (name: string) => {
			await openTool(page, name);
			return tools(page).locator(".sf-editing-find");
		};
		const spelling = await open("Spelling");
		await expect(spelling.locator("strong")).toHaveText(["definately"]);
		await expect(spelling.locator(".sf-editing-note")).toContainText("Perhaps: definitely");
		await shot(page, "editing-side-spelling");
		const grammar = await open("Grammar");
		await expect(grammar.locator("strong").filter({ hasText: "went" })).toHaveCount(1);
		await expect(grammar.first()).toContainText("Twice in a row. Perhaps: the"); // doubled words are here too
		await shot(page, "editing-side-grammar");
		await expect((await open("Passive sentences")).locator("strong")).toHaveText(["was lit"]);
		await expect((await open("Homophones")).filter({ hasText: "threw: tossed" })).toContainText("threw: tossed · through: in one side and out the other");
		await shot(page, "editing-side-homophones");

		const past = page.getByRole("radio", { name: "Past" });
		const slips = await open("Tenses");
		await expect(past).toHaveAttribute("aria-checked", "true"); // what most of the chapter is in
		await expect(slips.locator("strong").filter({ hasText: "opens" })).toHaveCount(1);
		await expect(slips.filter({ hasText: "He waits" }).locator("strong").filter({ hasText: "waits" })).toHaveCount(0); // speech
		await shot(page, "editing-side-tenses");
		await page.getByRole("radio", { name: "Present" }).click();
		await expect(slips.locator("strong").filter({ hasText: "walked" })).toHaveCount(1);
		await expect(slips.locator("strong").filter({ hasText: "opens" })).toHaveCount(0);
		await expect(page.getByRole("radio", { name: "Present" })).toBeFocused();
		await expect(page.locator(".sf-edit-mark", { hasText: "swung" })).toHaveCount(1);
	});

	test("the helper's finds follow the typing, and without it the tools say so and the others still work", async ({ page }) => {
		await openEditing(page);
		await tool(page, "Spelling").click();
		await expect(tool(page, "Spelling")).toContainText("1", { timeout: 20_000 });
		await page.evaluate(() => window.__app.editors!.focus("centre"));
		await page.keyboard.press(DOC_END);
		await page.keyboard.type(" She recieved it.");
		await expect(tools(page).locator(".sf-editing-find strong")).toHaveText(["definately", "recieved"]);
		await page.evaluate(() => { window.__app.controller.checkText = () => Promise.reject(new Error("gone")); });
		await page.keyboard.type(" Really.");
		await expect(tool(page, "Spelling")).toContainText("–");
		await expect(tools(page)).toContainText("The checker couldn’t be started");
		await openTool(page, "Filler words");
		await expect(tool(page, "Filler words")).toContainText("4");
		await openTool(page, "Grammar");
		await expect(tools(page)).toContainText("only doubled words are shown");
		await expect(tools(page).locator(".sf-editing-find strong")).toHaveText(["the the"]);
	});

	test("the counts follow the typing, and a find chosen straight after typing is still the right one", async ({ page }) => {
		await openEditing(page);
		await openTool(page, "Filler words");
		await page.evaluate(() => window.__app.editors!.focus("centre"));
		await page.keyboard.press(DOC_END);
		await page.keyboard.type(" It was really over.");
		await expect(tool(page, "Filler words")).toContainText("4");
		await page.keyboard.press("ControlOrMeta+Home");
		await page.keyboard.type("Moved along. ");
		await tools(page).locator(".sf-editing-find").first().click({ delay: 0 });
		expect(await selected(page)).toBe("just");
	});

	test("the tools change nothing: opening, stepping through and leaving writes no byte", async ({ page }) => {
		await openEditing(page);
		const before = await page.evaluate((p) => window.__preview.read(p), CH1);
		await expect(tool(page, "Spelling")).toContainText("1", { timeout: 20_000 });
		for (const name of ["Spelling", "Grammar", "Tenses", "Homophones", ...STYLE.filter((n) => !["Wordy phrases", "Clichés"].includes(n))]) { // the two with nothing to find here
			await openTool(page, name);
			await tools(page).locator(".sf-editing-find").first().click();
		}
		await go(page, "Storytelling");
		await page.waitForTimeout(2500); // past the save delay
		expect(await page.evaluate((p) => window.__preview.read(p), CH1)).toBe(before);
		expect(await page.evaluate(() => window.__app.running!.sessions?.live() ?? null)).toBeNull();
	});

	test("changing between storytelling and editing ends the writing session, by way of the library too; the text and undo carry across", async ({ page }) => {
		await openEditing(page);
		const live = () => page.evaluate(() => window.__app.running!.sessions?.live() !== null);
		await page.evaluate(() => window.__app.editors!.focus("centre"));
		await page.keyboard.press(DOC_END);
		await page.keyboard.type(" Honed.");
		expect(await live()).toBe(true);
		await go(page, "Novel");
		expect(await live()).toBe(true);
		await go(page, "Editing");
		expect(await live()).toBe(true); // back to the side it was made on
		await go(page, "Novel");
		await go(page, "Storytelling");
		expect(await live()).toBe(false);
		await page.evaluate(() => window.__app.editors!.focus("centre"));
		await expect(page.locator(".sf-slot--centre .cm-content")).toContainText("Honed.");
		await page.keyboard.press("ControlOrMeta+z");
		await expect(page.locator(".sf-slot--centre .cm-content")).not.toContainText("Honed.");
	});

	test("the project opens in storytelling after being left in editing, and Flip Side goes to the library", async ({ page }) => {
		await openEditing(page);
		await page.waitForTimeout(600);
		await page.reload();
		await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
		await page.locator("[data-recent='0']").click();
		await expect(page.getByRole("navigation", { name: "Storytelling" })).toBeVisible();
		await go(page, "Editing");
		await page.evaluate(() => window.__preview.emit("menu", "flip-face"));
		await expect(page.getByRole("navigation", { name: "Library" })).toBeVisible();
	});
});
