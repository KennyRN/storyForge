import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import * as path from "node:path";
import { copyThemeText } from "../../src/ui/themeMode/typeRows";
import { REGIONS } from "../../src/ui/themeMode/regions";
import { DEFAULT_PROJECT_SETTINGS } from "../../src/app/settings";
import { DEFAULT_COLOURS } from "../../src/ui/theme/themeModeDefaults";
import { openPreview, shot } from "./helpers";

// Brief 27 (decision 205): the theme mode's library side, the history in the centre, and what an older theme or project looks like after the update.

const PROJECT_MD = "_backstage/storyforge/project.md";
const menu = (page: Page, id: string) => page.evaluate((i) => window.__preview.emit("menu", i), id);
const layer = (page: Page) => page.locator("[data-theme-mode='open']");
const controls = (page: Page) => page.getByRole("region", { name: "Theme mode controls" });
const specimen = (page: Page) => layer(page).locator(".sf-slot--centre .sf-editor-pane > .sf-editor .cm-content");
const forgeTab = (page: Page, name: string) => layer(page).locator(".sf-rail").getByRole("tab", { name, exact: true });
const section = (page: Page, name: string) => controls(page).getByRole("tab", { name, exact: true }).click();
const flip = (page: Page) => menu(page, "flip-face");
const row = (page: Page, id: string) => controls(page).locator(`.sf-tm-colour[data-region="${id}"]`);
const rgb = (h: string) => `rgb(${[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(", ")})`;
const bg = (page: Page, sel: string) => layer(page).locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);

async function pick(page: Page, region: string, colourName: string): Promise<void> {
	await controls(page).getByRole("button", { name: `Choose ${region} from the palette`, exact: true }).click();
	await page.getByRole("option", { name: colourName, exact: true }).click();
}
async function openProject(page: Page): Promise<void> {
	await openPreview(page);
	await page.locator("[data-recent='0']").click();
	await page.waitForFunction(() => !!window.__app?.editors);
}
async function enter(page: Page): Promise<void> {
	await menu(page, "theme-mode");
	await expect(controls(page)).toBeVisible();
}
async function leave(page: Page): Promise<void> {
	await menu(page, "theme-mode");
	const b = page.getByRole("button", { name: "Discard" });
	if (await b.isVisible().catch(() => false)) await b.click();
	await expect(layer(page)).toHaveCount(0);
}
async function outside(page: Page, file: string, text: string): Promise<void> {
	await page.evaluate(async ({ file, text }) => {
		await window.__preview.touch(file, text);
		window.__preview.emit("watch-batch", { paths: [file], rescan: false });
	}, { file, text });
}
function folderState(dir: string): Map<string, string> {
	const out = new Map<string, string>();
	const walk = (d: string): void => {
		for (const name of readdirSync(d)) {
			const full = path.join(d, name);
			if (statSync(full).isDirectory()) walk(full);
			else out.set(path.relative(dir, full), createHash("sha1").update(readFileSync(full)).digest("hex"));
		}
	};
	walk(dir);
	return out;
}
const PURPOSES = [...new Set(REGIONS.flatMap((r) => r.purposes))];
/** Every themed colour as the page draws it. */
const look = (page: Page) =>
	page.evaluate((all) => Object.fromEntries(all.map((p) => {
		const i = document.createElement("i");
		i.style.color = `var(--purpose-${p})`;
		document.body.append(i);
		const c = getComputedStyle(i).color;
		i.remove();
		return [p, c];
	})), PURPOSES);
const realPlace = (page: Page) => page.evaluate(() => { const n = window.__app!.nav; return { face: n.face, tab: n.forgeTab, view: n.centreView, book: n.book, library: n.libraryBook, chapter: n.chapter }; });

test.describe("the theme mode's library side", () => {
	test("flipping, visiting every tab, choosing, trying to change things, typing and leaving leave the project byte for byte as it was, and the real window where it was", async ({ page }) => {
		const errors: string[] = [];
		await openProject(page);
		page.on("pageerror", (e) => errors.push(e.message)); // from here: openPreview's own reload cuts off the start screen's requests, which WebKit reports as errors
		const dir = (await page.evaluate(() => window.__preview.root()))!;
		const before = folderState(dir);
		const place = await realPlace(page);
		await enter(page);
		await layer(page).getByRole("button", { name: "Show the storyForge side" }).click();
		await expect(layer(page).locator(".sf-left")).toHaveAttribute("data-face", "storyforge");
		await expect(forgeTab(page, "novel")).toHaveAttribute("aria-selected", "true");

		// the novel tab: a chapter is chosen, a length typed, one archived, a new one asked for, the plot note typed in
		await layer(page).locator(".sf-placed-zone .sf-list").getByText("How they fought at Aldreth").click();
		const context = layer(page).locator(".sf-chapter-context");
		await expect(context.locator(".sf-chapter-text")).toContainText("A sample chapter");
		await layer(page).getByRole("button", { name: /New chapter/ }).click();
		await expect(layer(page).locator(".sf-unplaced-list [role='listitem'], .sf-unplaced-list > *")).toHaveCount(2);
		await context.locator(".sf-ctx-plot .cm-content").click();
		await page.keyboard.type("not kept");
		await layer(page).locator(".sf-overview .sf-section-field .cm-content").click();
		await page.keyboard.type("not kept either");

		// the series tab: a novel is chosen, and its cover's menu does nothing
		await forgeTab(page, "series").click();
		await layer(page).locator(".sf-left").getByText("The Reed Cutters of Crowland").click();
		await expect(layer(page).locator(".sf-novel-context")).toContainText("The Reed Cutters of Crowland");
		await layer(page).locator(".sf-novel-context").getByRole("button", { name: "Choose a cover for The Reed Cutters of Crowland" }).click();
		await expect(layer(page).locator(".sf-cover[data-state='image']").first()).toBeVisible();
		await expect(layer(page).locator(".sf-cover[data-state='error']").first()).toBeVisible();
		await expect(layer(page).locator(".sf-cover[data-state='placeholder']").first()).toBeVisible();

		// the Codex and the archive: an entry opens in the centre, and unarchiving does nothing
		await forgeTab(page, "codex").click();
		await layer(page).getByRole("tree").getByRole("treeitem", { name: "William", exact: true }).click();
		await expect(layer(page).locator(".sf-slot--library[aria-label='Codex entry'] .cm-content")).toBeVisible();
		await forgeTab(page, "archive").click();
		await layer(page).locator(".sf-archive-open").first().click();
		await expect(layer(page).locator(".sf-slot--library[aria-label='Archived item']")).toContainText("Archived. Unarchive it to edit.");
		await layer(page).getByRole("button", { name: /^Unarchive / }).first().click();
		await expect(layer(page).locator(".sf-archive-open")).toHaveCount(2);

		// and back, by the library side's own icon
		await layer(page).locator(".sf-tab--flip").click();
		await expect(specimen(page)).toContainText("A month after the fight");
		await expect(page.getByRole("alert")).toHaveCount(0); // nothing was refused, and nothing asked to be saved
		await leave(page);
		expect(await realPlace(page)).toEqual(place);
		expect(folderState(dir)).toEqual(before);
		expect(errors).toEqual([]);
	});

	test("the real window's own side, tab and choices are untouched when it was on the library side", async ({ page }) => {
		await openProject(page);
		await flip(page); // the real one: the mode isn't open
		await page.getByRole("tab", { name: "series", exact: true }).click();
		const place = await realPlace(page);
		expect(place.face).toBe("storyforge");
		await enter(page);
		await expect(layer(page).locator(".sf-left")).toHaveAttribute("data-face", "storytelling"); // it always opens there
		await flip(page);
		await forgeTab(page, "archive").click();
		await flip(page);
		expect(await realPlace(page)).toEqual(place);
		await leave(page);
		expect(await realPlace(page)).toEqual(place);
		await expect(page.getByRole("tab", { name: "series", exact: true })).toHaveAttribute("aria-selected", "true");
	});

	test("the controls stay as they are when it flips: the same tab, the same place, the changes kept", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await section(page, "colours");
		await pick(page, "panel background", "ambient-dk03");
		const panel = controls(page).getByRole("tabpanel");
		await panel.evaluate((e) => (e.scrollTop = 300));
		await flip(page);
		await expect(controls(page).getByRole("tab", { name: "colours", exact: true })).toHaveAttribute("aria-selected", "true");
		expect(await panel.evaluate((e) => e.scrollTop)).toBe(300);
		await expect(row(page, "sur-panel-bg")).toContainText("ambient-dk03");
		await flip(page);
		expect(await panel.evaluate((e) => e.scrollTop)).toBe(300);
	});

	test("each side lists only its own rows; a row the open library tab doesn't draw says which does", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await section(page, "colours");
		for (const id of ["prg-fill", "prg-track", "txt-placed", "txt-unplaced", "cov-empty", "txt-accent-hst", "acc-ring-heat"]) await expect(row(page, id), id).toHaveCount(0);
		await expect(row(page, "dat-bar-chp")).toHaveCount(1);
		await flip(page);
		for (const id of ["prg-fill", "prg-track", "txt-placed", "txt-unplaced", "cov-empty"]) await expect(row(page, id), id).toHaveCount(1);
		for (const id of ["dat-bar-chp", "txt-accent-hst", "acc-ring-heat"]) await expect(row(page, id), id).toHaveCount(0);
		await expect(row(page, "txt-placed").locator(".sf-tm-notshown")).toBeHidden();
		await forgeTab(page, "codex").click();
		await expect(row(page, "txt-placed").locator(".sf-tm-notshown")).toHaveText("shown on the novel tab");
		await section(page, "text styles");
		await expect(controls(page).getByLabel("placed font", { exact: true })).toHaveCount(1);
		await expect(controls(page).getByLabel("novel title font", { exact: true })).toHaveCount(0);
		await flip(page);
		await expect(controls(page).getByLabel("placed font", { exact: true })).toHaveCount(0);
		await expect(controls(page).getByLabel("novel title font", { exact: true })).toHaveCount(1);
	});

	test("the bars, the lists and the empty cover follow their rows on the specimen, and in the app after Save", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await flip(page);
		await section(page, "colours");
		await pick(page, "progress bar fill", "flash-d01");
		await pick(page, "progress bar track", "ambient-dk04");
		await pick(page, "placed chapters", "blue-an00");
		await pick(page, "empty cover", "blue-sh05");
		const drawn = await look(page);
		expect(await bg(page, ".sf-overview .sf-bar-fill")).toBe(drawn["data-fill"]);
		expect(drawn["data-fill"]).toBe(drawn["progress-fill"]);
		expect(drawn["data-fill"]).not.toBe(rgb(DEFAULT_COLOURS["prg-fill"]));
		expect(drawn["placed"]).not.toBe(rgb(DEFAULT_COLOURS["txt-placed"]));
		await controls(page).getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByRole("status").filter({ hasText: "Saved the theme" })).toBeVisible();
		await leave(page);
		expect(await look(page)).toEqual(drawn);
	});

	test("opening the notices tab on the library side flips to storytelling, where its sample page is; leaving the tab doesn't flip back", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await flip(page);
		await section(page, "notices");
		await expect(layer(page).locator(".sf-left")).toHaveAttribute("data-face", "storytelling");
		await expect(specimen(page)).toContainText("A sample page");
		await flip(page); // by hand, with the tab still open: the samples go, and come back with the chapter
		await expect(page.getByText("Sample notice:")).toHaveCount(0);
		await flip(page);
		await expect(specimen(page)).toContainText("A sample page");
		await section(page, "colours");
		await expect(specimen(page)).toContainText("A month after the fight");
		await expect(layer(page).locator(".sf-left")).toHaveAttribute("data-face", "storytelling");
	});

	test("above the controls: the chosen chapter's card on the novel tab, the chosen novel's on series, nothing on codex and archive; 40 / 60", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await flip(page);
		const card = layer(page).locator(".sf-tm-contextcard");
		const box = layer(page).locator(".sf-tm-controlscard");
		await expect(card.locator(".sf-ctx-plot")).toBeVisible();
		const [a, b] = [(await card.boundingBox())!.height, (await box.boundingBox())!.height];
		expect(a / (a + b)).toBeCloseTo(0.4, 1);
		await shot(page, "theme-mode-novel");
		await forgeTab(page, "series").click();
		await expect(card.locator(".sf-novel-ctx-title")).toHaveText("Hereward the Wake");
		await shot(page, "theme-mode-series");
		for (const t of ["codex", "archive"]) {
			await forgeTab(page, t).click();
			await expect(card).toBeHidden();
		}
	});

	test("the panel widths tab names the view in sight and sets it, and Save writes each view that changed", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await section(page, "panel widths");
		const name = controls(page).getByRole("tabpanel").locator(".sf-tm-groupname");
		await expect(name).toHaveText("storytelling");
		await flip(page);
		for (const [t, shown] of [["series", "series"], ["codex", "Codex"], ["archive", "archive"], ["novel", "novel"]]) {
			await forgeTab(page, t).click();
			await expect(name).toHaveText(new RegExp(`^${shown}$`, "i"));
		}
		const left = layer(page).locator(".sf-left");
		const was = (await left.boundingBox())!.width;
		await controls(page).getByLabel("left panel width", { exact: true }).fill("26");
		await expect.poll(async () => (await left.boundingBox())!.width).toBeGreaterThan(was + 10);
		await forgeTab(page, "series").click();
		await controls(page).getByLabel("left panel width", { exact: true }).fill("24");
		await controls(page).getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByRole("status").filter({ hasText: "2 panel widths" })).toBeVisible();
		const real = await page.evaluate(() => (["novel", "series", "codex"] as const).map((v) => window.__app!.panelWidths(v).story));
		expect(real.slice(0, 2)).toEqual([26, 24]);
		await leave(page);
	});

	test("Undo in a library field takes back what was typed there, not in the specimen", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await specimen(page).click();
		await page.keyboard.type("QQ");
		await flip(page);
		const plot = layer(page).locator(".sf-ctx-plot .cm-content");
		await plot.click();
		await page.keyboard.type("ZZ");
		await expect(plot).toContainText("ZZ");
		await menu(page, "undo");
		await expect(plot).not.toContainText("ZZ");
		await flip(page);
		await expect(specimen(page)).toContainText("QQ");
	});
});

test.describe("the history in the centre", () => {
	const history = (page: Page) => layer(page).getByRole("region", { name: "Word count history" });
	const icon = (page: Page) => layer(page).getByRole("button", { name: "Open the history" });

	test("it takes the chapter's place beside the controls, its colours follow their rows, and the chapter comes back with its text and caret", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await specimen(page).click();
		await page.keyboard.type("QQ");
		const caret = () => specimen(page).evaluate(() => { const s = getSelection()!; return [s.anchorNode?.textContent?.slice(0, 20), s.anchorOffset]; });
		const was = await caret();
		await icon(page).click();
		await expect(history(page)).toBeVisible();
		await expect(page.getByRole("dialog")).toHaveCount(0);
		await section(page, "colours");
		await expect(row(page, "txt-accent-hst")).toHaveCount(1);
		await expect(row(page, "acc-ring-heat")).toHaveCount(1);
		for (const c of ["sf-heat--4", "sf-heat--loss-1", "sf-heat--empty"]) await expect(history(page).locator(`.${c}`).first(), c).toBeVisible();
		const strongest = await bg(page, ".sf-heat--4");
		await pick(page, "heat map, words gained", "flash-d01");
		expect(await bg(page, ".sf-heat--4")).not.toBe(strongest);
		await shot(page, "theme-mode-history");
		await icon(page).click();
		await expect(history(page)).toHaveCount(0);
		await expect(row(page, "txt-accent-hst")).toHaveCount(0);
		await expect(specimen(page)).toContainText("QQ");
		await specimen(page).evaluate((e) => (e as HTMLElement).focus());
		expect(await caret()).toEqual(was);
	});

	test("Escape and flipping close it", async ({ page }) => {
		await openProject(page);
		await enter(page);
		await icon(page).click();
		await history(page).getByRole("tab", { name: "stats" }).click();
		await page.keyboard.press("Escape");
		await expect(history(page)).toHaveCount(0);
		await expect(layer(page)).toBeVisible();
		await icon(page).click();
		await expect(history(page)).toBeVisible();
		await flip(page);
		await flip(page);
		await expect(history(page)).toHaveCount(0);
	});
});

test.describe("updating changes nothing (Brief 27 §7)", () => {
	const OWN = "data-colour: orange\nrail-colour: bg4\nchapter-bar-colour: purple\nplaced-colour: blue\nunplaced-colour: purple\ntype-title-size: 28\n";
	const LATER = new Set(REGIONS.filter((r) => r.since).flatMap((r) => r.purposes));
	const later = (l: Record<string, string>) => Object.fromEntries(Object.entries(l).filter(([p]) => LATER.has(p) && p !== "cover-empty-icon")); // the empty cover's icon is cut out of the panel, so it follows the theme's panel background, as in 1.14.0

	test("a project's own bar and list colours stay with no theme, with a theme saved by 1.14.0, and on the built-in under its old name", async ({ page }) => {
		await openProject(page);
		await outside(page, PROJECT_MD, `---\nformat-version: 1\n${OWN}---\n`);
		await expect(page.locator("html")).toHaveAttribute("data-data-colour", "orange");
		const own = later(await look(page));
		const titleSize = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ts-title-size").trim());
		const size = await titleSize();
		// a theme file as 1.14.0 wrote it: none of the later rows
		const old = copyThemeText("Mine", { ...DEFAULT_COLOURS, "sur-panel-bg": "102030" }, DEFAULT_PROJECT_SETTINGS, REGIONS.filter((r) => !r.since), { palette: "Everforest Soft Dark" }).replace(/### Title\n[\s\S]*$/, "");
		await outside(page, "_backstage/storyforge/themes/Mine.md", old);
		await outside(page, PROJECT_MD, `---\nformat-version: 1\n${OWN}theme: themes/Mine.md\n---\n`);
		await expect.poll(async () => (await look(page))["panel-bg"]).toBe("rgb(16, 32, 48)");
		expect(later(await look(page))).toEqual(own);
		expect((await look(page))["cover-empty-icon"]).toBe("rgb(16, 32, 48)");
		expect(await titleSize()).toBe(size);
		await expect(page.getByRole("status").filter({ hasText: "palette" })).toHaveCount(0); // and no warning about its palette
		await outside(page, PROJECT_MD, `---\nformat-version: 1\n${OWN}theme: Everforest Soft Dark\n---\n`);
		await expect.poll(async () => (await look(page))["panel-bg"]).toBe(rgb(DEFAULT_COLOURS["sur-panel-bg"]));
		expect(later(await look(page))).toEqual(own);
		// the theme mode opens on what is drawn, and entering changes nothing
		const before = await look(page);
		await enter(page);
		expect(await look(page)).toEqual(before);
		await expect(controls(page).getByLabel("theme", { exact: true })).toHaveValue("new:Forge Temper (modified)");
		await leave(page);
		expect(await look(page)).toEqual(before);
		// choosing the plain built-in gives its own colours throughout
		await outside(page, PROJECT_MD, `---\nformat-version: 1\n${OWN}theme: Forge Temper\n---\n`);
		await expect.poll(async () => (await look(page))["data-fill"]).toBe(rgb(DEFAULT_COLOURS["prg-fill"]));
	});
});
