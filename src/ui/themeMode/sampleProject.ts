import { createProject } from "../../core/openProject";
import { createContinuingChapter } from "../../core/chapterCreation";
import {
	archiveChapter,
	createBook,
	createChapter,
	renameBookTitle,
	renameChapterTitle,
	writeBookChapterOrder,
	writeBookCoverImage,
	writeBookCoverName,
	writeBookPlannedChapterLength,
	writeBookPlannedNovelLength,
	writeBookSynopsis,
	writeChapterLocation,
	writeChapterPlot,
	writeChapterPov,
	writeDefaultPov,
	type CodexRef,
} from "../../core/book";
import { archiveCodexItem, createCodexNote, setCodexEntryType } from "../../core/codex";
import { appendSession } from "../../core/sessionFiles";
import { addDaysISO, mostRecentMondayISO, todayISOInEngland } from "../../core/historyMath";
import { bookWordCountFilePath, libraryChapterPath } from "../../core/paths";
import { writeSeriesDescription, writeSeriesOrder } from "../../core/series";
import { countWords } from "../../core/wordCount";
import { Project } from "../../core/project";
import type { SessionRecord } from "../../core/sessions";
import { SampleStore } from "./sampleStore";
import { SPECIMEN_CHAPTER_BODY, SPECIMEN_CHAPTER_TITLE } from "./specimen/prose";
import { SPECIMEN_NOTES } from "./specimen/codex";
import { specimenCover } from "./specimen/cover";
import { ARCHIVED_NOTE, SAMPLE_NOVELS, SPECIMEN_DESCRIPTION, SPECIMEN_PLOT, SPECIMEN_SYNOPSIS } from "./specimen/library";

export const SPECIMEN_SERIES = "Last of the English";
export const SPECIMEN_NOVEL = "Hereward the Wake";
const SPECIMEN_INDEX = 2;
export const SPECIMEN_PLANNED_CHAPTER_LENGTH = 2500;
/** Kingsley's own chapter titles with each one's length in words (the specimen's chapter, the third, has its real text): at the target, short, nearly there, over it, more than three times over, and empty. */
const CHAPTERS: ReadonlyArray<readonly [title: string, words: number]> = [
	["How they held a great meeting in the hall of Ely", SPECIMEN_PLANNED_CHAPTER_LENGTH],
	["How they fought at Aldreth", 430],
	[SPECIMEN_CHAPTER_TITLE, 0],
	["How Hereward played the potter; and how he cheated the king", 3350],
	["How they fought again at Aldreth", 8120],
	["How King William took counsel of a churchman", 0],
];
const UNPLACED: ReadonlyArray<readonly [title: string, words: number]> = [["How the monks of Ely did after their kind", 610], ["How Hereward went to the greenwood", 240]];
const ARCHIVED: readonly [title: string, words: number] = ["How Abbot Thorold was put to ransom", 380];
const FILLER = "A sample chapter, there for the chapter list. It holds a few words so that the bars and the figures have something to show.".split(" ");
/** Exactly this many words of filler. */
const filler = (words: number): string => (words ? Array.from({ length: words }, (_, i) => FILLER[i % FILLER.length]).join(" ") : "");

export interface SampleProject {
	project: Project;
	store: SampleStore;
	book: string;
	chapter: string;
	/** The chapters' file names in order. */
	chapters: string[];
}

/** The project's own write methods, made to do nothing: a Codex action in the specimen quietly has no effect (decision 188). The frozen store underneath still throws if anything gets past. */
function makeWritesInert(project: Project): void {
	const none = async (): Promise<void> => undefined;
	Object.assign(project, { writeText: none, writeBinary: none, createFile: none, createFolder: none, rename: none, retire: async () => "", updateText: none, modifyFrontmatter: none, modifyCodexNoteAliases: none });
}

type Days = Record<string, Record<string, number>>;
const yamlHistory = (chapterWords: Record<string, number>, days: Days): string => {
	const nets = Object.values(days).flatMap((d) => Object.values(d));
	const sum = (list: number[]): number => list.reduce((x, y) => x + y, 0);
	const lines = ["version: 2", `current: ${sum(Object.values(chapterWords))}`, `lifetimeWritten: ${sum(nets.filter((n) => n > 0))}`, `lifetimeRemoved: ${-sum(nets.filter((n) => n < 0))}`, "chapters:"];
	for (const [f, w] of Object.entries(chapterWords)) lines.push(`  ${f}:`, `    words: ${w}`, "    archivedWords: null");
	lines.push("daily:");
	for (const [day, byChapter] of Object.entries(days).sort(([x], [y]) => (x < y ? -1 : 1))) {
		lines.push(`  ${day}:`, `    net: ${sum(Object.values(byChapter))}`, "    chapters:");
		for (const [f, n] of Object.entries(byChapter)) lines.push(`      ${f}: ${n}`);
	}
	return lines.join("\n") + "\n";
};

/**
 * The weeks before the last one, oldest first: each day's net words, Monday to Sunday (a week the author was away is empty). Days and weeks share one scale, so
 * between them they show every step of gain and of loss.
 */
const PAST_WEEKS: ReadonlyArray<readonly number[]> = [
	[340, 0, 430, 260, 0, 630, 0],
	[0, 360, 0, 520, 180, 0, 0],
	[610, 0, 860, 0, 240, 0, 320],
	[0, 0, 0, 0, 0, 0, 0],
	[210, 450, 0, 1150, 0, 680, 0],
	[-180, 0, 150, -640, 0, 0, 0],
	[0, 490, 310, 0, 780, 0, 270],
	[960, 0, 0, 570, 1020, 0, 390],
	[-1250, -420, 0, -980, 0, 0, 0],
	[0, 230, 0, 330, 0, 530, 0],
	[430, 0, 620, 0, 290, 0, 0],
	[-90, 0, 0, 0, 0, 100, 0],
	[0, 730, 0, 670, 0, 820, 490],
	[-1720, -640, -1050, -310, 0, 0, 0],
	[380, 0, 260, 0, 0, 470, 0],
	[0, 0, 0, 0, 0, 0, 0],
	[170, 550, 0, 450, 0, 0, 220],
	[0, 0, -520, -350, 0, 0, 130],
	[630, 0, 500, 0, 580, 0, 0],
	[0, 320, 0, 410, 0, 200, 0],
];

/**
 * Builds the specimen's project in memory (Brief 25 §2, decision 183; Brief 27 §3): a real project in the 0.17 layout (a series of three novels, their
 * chapters, a Codex, an archive, a word-count history and some sessions), made with the core's own creation routes, then frozen. The history and the
 * sessions are dated relative to `now`, so today's and the week's figures are never zero.
 */
export async function buildSampleProject(now: Date = new Date()): Promise<SampleProject> {
	const store = new SampleStore();
	const today = todayISOInEngland(now);
	const began = addDaysISO(mostRecentMondayISO(addDaysISO(today, -6)), -7 * PAST_WEEKS.length);
	const { folderName: book, chapterFilename: first } = await createProject(store, "sample", { seriesTitle: SPECIMEN_SERIES, now: new Date(`${began}T12:00:00Z`) });
	const project = await Project.open(store);
	const seed = async (code: string, file: string, body: string): Promise<number> => {
		store.seed(libraryChapterPath(code, file), body);
		await project.refresh(libraryChapterPath(code, file));
		return countWords(body);
	};
	await renameBookTitle(project, book, SPECIMEN_NOVEL);
	// A planned chapter length, so the chapter length bar shows in the specimen: the chapter is about 2,200 words, so the bar is nearly full with some rail showing.
	await writeBookPlannedChapterLength(project, book, SPECIMEN_PLANNED_CHAPTER_LENGTH);
	await writeBookPlannedNovelLength(project, book, 40000);
	const chapters = [first];
	for (let i = 1; i < CHAPTERS.length; i++) chapters.push((await createContinuingChapter(project, book, chapters[i - 1])).filename);
	await writeBookChapterOrder(project, book, chapters);
	const words: Record<string, number> = {};
	for (const [i, [title, length]] of CHAPTERS.entries()) {
		await renameChapterTitle(project, book, chapters[i], title);
		words[chapters[i]] = await seed(book, chapters[i], i === SPECIMEN_INDEX ? SPECIMEN_CHAPTER_BODY : filler(length));
	}
	for (const [title, length] of [...UNPLACED, ARCHIVED]) {
		const { filename } = await createChapter(project, book);
		await renameChapterTitle(project, book, filename, title);
		const count = await seed(book, filename, filler(length));
		if (title === ARCHIVED[0]) await archiveChapter(project, book, filename);
		else words[filename] = count;
	}
	for (const note of [...SPECIMEN_NOTES, ARCHIVED_NOTE]) {
		const entry = await createCodexNote(project, null, { filename: `${note.name}.md`, content: note.body });
		await setCodexEntryType(project, entry.path, note.type);
		if (note === ARCHIVED_NOTE) await archiveCodexItem(project, entry.path);
	}
	const specimen = chapters[SPECIMEN_INDEX];
	const ref = (name: string): CodexRef => ({ path: `Codex/${name}.md`, name });
	await writeDefaultPov(project, book, "Codex/Hereward.md", "Hereward");
	await writeChapterPov(project, book, specimen, [ref("Sir Dade")]);
	await writeChapterLocation(project, book, specimen, [ref("Cambridge")]);
	await writeChapterLocation(project, book, first, [ref("Ely")]);
	await writeChapterPlot(project, book, specimen, SPECIMEN_PLOT);
	await writeBookSynopsis(project, book, SPECIMEN_SYNOPSIS);
	await writeSeriesDescription(project, SPECIMEN_DESCRIPTION);
	await writeBookCoverImage(project, book, specimenCover().buffer as ArrayBuffer, "png");
	// The two invented novels: one with no cover, one whose cover is recorded and isn't there.
	const others: string[] = [];
	for (const novel of SAMPLE_NOVELS) {
		const { folderName } = await createBook(project, novel.title, now);
		others.push(folderName);
		await writeBookSynopsis(project, folderName, novel.synopsis);
		if (novel.cover === "missing") await writeBookCoverName(project, folderName, "cover.png");
		for (const [title, length] of novel.chapters) {
			const { filename } = await createContinuingChapter(project, folderName, null);
			await renameChapterTitle(project, folderName, filename, title);
			await seed(folderName, filename, filler(length));
		}
	}
	await writeSeriesOrder(project, [book, ...others]);

	// The history: about five months, ending today; the last week is the specimen chapter's.
	const other = chapters[SPECIMEN_INDEX + 1];
	const days: Days = {
		[addDaysISO(today, -6)]: { [specimen]: 640 },
		[addDaysISO(today, -4)]: { [specimen]: 980, [other]: 120 },
		[addDaysISO(today, -3)]: { [specimen]: 410 },
		[addDaysISO(today, -1)]: { [specimen]: 560 },
		[today]: { [specimen]: 240 },
	};
	PAST_WEEKS.forEach((week, w) => {
		const file = chapters[[0, 1, 3, 4][Math.floor((w * 4) / PAST_WEEKS.length)]];
		week.forEach((net, d) => net && (days[addDaysISO(began, w * 7 + d)] = { [file]: net }));
	});
	await project.updateText(bookWordCountFilePath(book), () => yamlHistory(words, days));
	const session = (id: string, day: string, hour: number, net: number): SessionRecord => ({
		id,
		start: `${day}T${String(hour).padStart(2, "0")}:00:00+00:00`,
		end: `${day}T${String(hour + 1).padStart(2, "0")}:10:00+00:00`,
		day,
		net,
		chapters: [{ path: libraryChapterPath(book, specimen), net }],
		unreliable: false,
		recovered: false,
	});
	await appendSession(project, session("sample-a", addDaysISO(today, -3), 10, 410), "sample");
	await appendSession(project, session("sample-b", addDaysISO(today, -1), 14, 560), "sample");
	store.freeze();
	makeWritesInert(project);
	return { project, store, book, chapter: specimen, chapters };
}
