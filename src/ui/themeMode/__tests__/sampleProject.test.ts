import { describe, expect, it } from "vitest";
import { buildSampleProject } from "../sampleProject";
import { dayNetsFromStats, getBookWordStats, heatmapStartMonday, weekNetsFromDayNets } from "../../../core/history";
import { getArchivedCodexItems, getCodexView } from "../../../core/codex";
import { getArchivedChapters, getBookChapters } from "../../../core/book";
import { readSessions } from "../../../core/sessionFiles";
import { todayISOInEngland } from "../../../core/historyMath";
import { getSeriesBooks } from "../../../core/series";
import { readBookFrontmatter } from "../../../core/book";
import { bookBackstagePath, libraryChapterPath } from "../../../core/paths";
import { DEFAULT_PROJECT_SETTINGS } from "../../../app/settings";
import { averagePace, bookOfChapter } from "../../../core/sessionFigures";
import { heatScale, heatStep } from "../../screens/history/heatmap";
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


	it("is a real project: three novels, their chapters, a Codex, an archive, a history and sessions", async () => {
		const now = new Date("2026-12-18T12:00:00Z");
		const s = await buildSampleProject(now);
		expect(getSeriesBooks(s.project).ordered.length).toBe(3);
		const { ordered, unplaced } = getBookChapters(s.project, s.book);
		expect(ordered.length).toBe(6);
		expect(unplaced.length).toBe(2);
		// Against the 2,500 target: at it, short, nearly there, over, more than three times over, and empty.
		const words = ordered.map((c) => s.project.wordCount(libraryChapterPath(s.book, c.name)));
		expect(words[0]).toBe(2500);
		expect(words[4]).toBeGreaterThan(7500);
		expect(words[5]).toBe(0);
		expect(getArchivedChapters(s.project).length).toBe(1);
		expect(getArchivedCodexItems(s.project).length).toBe(1);
		const stats = await getBookWordStats(s.project, s.book, now);
		expect(stats.todayNet).toBe(240);
		expect(stats.weekNet).toBeGreaterThan(240);
		expect(stats.current).toBe(Object.values(stats.daily).reduce((n, d) => n + d.net, 0)); // the days account for every word
		const { sessions } = readSessions(s.project);
		expect(sessions.map((r) => bookOfChapter(r.chapters[0].path))).toEqual([s.book, s.book]);
		expect(averagePace(sessions, { minShownMinutes: DEFAULT_PROJECT_SETTINGS.sessionMinShownMinutes, editingWpm: DEFAULT_PROJECT_SETTINGS.sessionEditingWpm }).sessions).toBe(2); // the history shows a pace
		const tree = getCodexView(s.project, "codex");
		expect(JSON.stringify(tree)).toContain("Hereward");
		expect(todayISOInEngland(now)).toBe("2026-12-18");
	});

	it("has a cover in each state: a picture, none, and one that is recorded and missing", async () => {
		const s = await buildSampleProject();
		const [first, second, third] = getSeriesBooks(s.project).ordered.map((f) => f.name);
		const cover = (book: string): { name: string | null; there: boolean } => {
			const name = readBookFrontmatter(s.project, book)?.coverImage ?? null;
			return { name, there: !!name && s.project.exists(`${bookBackstagePath(book)}/${name}`) };
		};
		expect(cover(first)).toEqual({ name: "cover.png", there: true });
		expect(cover(second)).toEqual({ name: null, there: false });
		expect(cover(third)).toEqual({ name: "cover.png", there: false });
	});

	it("has about five months of history that shows every step of gain and of loss, whatever day it is opened on", async () => {
		for (let i = 0; i < 7; i++) {
			const now = new Date(Date.UTC(2026, 11, 14 + i, 12));
			const s = await buildSampleProject(now);
			const stats = await getBookWordStats(s.project, s.book, now);
			const from = heatmapStartMonday(todayISOInEngland(now), Object.keys(stats.daily), readBookFrontmatter(s.project, s.book)?.started);
			const days = dayNetsFromStats(stats, from, todayISOInEngland(now));
			const weeks = weekNetsFromDayNets(days);
			expect(weeks.length).toBeGreaterThanOrEqual(20);
			const max = heatScale(days, weeks);
			const steps = new Set([...days, ...weeks].filter((d) => d.net).map((d) => (d.net < 0 ? -1 : 1) * heatStep(d.net, max)));
			expect([...steps].sort((a, b) => a - b), now.toISOString()).toEqual([-4, -3, -2, -1, 1, 2, 3, 4]);
		}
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
