import { describe, expect, it } from "vitest";
import { buildSampleProject } from "../sampleProject";
import { getBookWordStats } from "../../../core/history";
import { getCodexView } from "../../../core/codex";
import { getBookChapters } from "../../../core/book";
import { readSessions } from "../../../core/sessionFiles";
import { todayISOInEngland } from "../../../core/historyMath";
import { getSeriesBooks } from "../../../core/series";
import { readBookFrontmatter } from "../../../core/book";
import { libraryChapterPath } from "../../../core/paths";
import { chapterLengthBarState } from "../../overviews/bars";

describe("the theme mode's sample project", () => {
	it("has a planned chapter length of 2,500, so the chapter length bar is shown, nearly full, on entering", async () => {
		const s = await buildSampleProject();
		const target = readBookFrontmatter(s.project, s.book)?.plannedChapterLength ?? null;
		expect(target).toBe(2500);
		const bar = chapterLengthBarState(s.project.wordCount(libraryChapterPath(s.book, s.chapter)), target);
		expect(bar.shown).toBe(true);
		expect(bar.ratio).toBeGreaterThan(0.7);
		expect(bar.ratio).toBeLessThan(1);
	});


	it("is a real project: one novel, five chapters, seven Codex entries, a history and sessions", async () => {
		const s = await buildSampleProject(new Date("2026-12-18T12:00:00Z"));
		expect(getSeriesBooks(s.project).ordered.length).toBe(1);
		expect(getBookChapters(s.project, s.book).ordered.length).toBe(5);
		const stats = await getBookWordStats(s.project, s.book, new Date("2026-12-18T12:00:00Z"));
		expect(stats.todayNet).toBe(240);
		expect(stats.weekNet).toBeGreaterThan(240);
		expect(readSessions(s.project).sessions.length).toBe(2);
		const tree = getCodexView(s.project, "codex");
		expect(JSON.stringify(tree)).toContain("Hereward");
		expect(todayISOInEngland(new Date("2026-12-18T12:00:00Z"))).toBe("2026-12-18");
	});

	it("does nothing on a write at the project, and the store throws underneath, listing what got past", async () => {
		const s = await buildSampleProject();
		const path = "Codex/Hereward.md";
		const before = await s.project.readText(path);
		await s.project.writeText(path, "changed"); // inert
		await s.project.createFile("Codex/New.md", "x");
		expect(await s.project.readText(path)).toBe(before);
		expect(s.project.exists("Codex/New.md")).toBe(false);
		expect(s.store.refused).toEqual([]);
		await expect(s.project.fs.writeText("_backstage/storyforge/probe.md", "x")).rejects.toThrow(/read-only/);
		expect(s.store.refused.length).toBe(1);
	});
});
