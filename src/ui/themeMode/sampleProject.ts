import { createProject } from "../../core/openProject";
import { createContinuingChapter } from "../../core/chapterCreation";
import { renameBookTitle, writeBookPlannedChapterLength, renameChapterTitle, writeBookChapterOrder } from "../../core/book";
import { createCodexNote, setCodexEntryType } from "../../core/codex";
import { appendSession } from "../../core/sessionFiles";
import { addDaysISO, todayISOInEngland } from "../../core/historyMath";
import { bookWordCountFilePath, libraryChapterPath } from "../../core/paths";
import { countWords } from "../../core/wordCount";
import { Project } from "../../core/project";
import type { SessionRecord } from "../../core/sessions";
import { SampleStore } from "./sampleStore";
import { SPECIMEN_CHAPTER_BODY, SPECIMEN_CHAPTER_TITLE } from "./specimen/prose";
import { SPECIMEN_NOTES } from "./specimen/codex";

export const SPECIMEN_SERIES = "Last of the English";
export const SPECIMEN_NOVEL = "Hereward the Wake";
/** Kingsley's own chapter titles; the specimen's chapter is the third. */
const CHAPTERS: readonly string[] = ["How they held a great meeting in the hall of Ely", "How they fought at Aldreth", SPECIMEN_CHAPTER_TITLE, "How Hereward played the potter; and how he cheated the king", "How they fought again at Aldreth"];
const SPECIMEN_INDEX = 2;
export const SPECIMEN_PLANNED_CHAPTER_LENGTH = 2500;
const FILLER = "A sample chapter, there for the chapter list. It holds a few words so that the bars and the figures have something to show. ";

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

const yamlHistory = (book: string, chapterWords: Record<string, number>, days: Record<string, Record<string, number>>): string => {
	const lines = ["version: 2", `current: ${Object.values(chapterWords).reduce((a, b) => a + b, 0)}`, `lifetimeWritten: ${Object.values(chapterWords).reduce((a, b) => a + b, 0)}`, "lifetimeRemoved: 0", "chapters:"];
	for (const [f, w] of Object.entries(chapterWords)) lines.push(`  ${f}:`, `    words: ${w}`, "    archivedWords: null");
	lines.push("daily:");
	for (const [day, byChapter] of Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1))) {
		lines.push(`  ${day}:`, `    net: ${Object.values(byChapter).reduce((a, b) => a + b, 0)}`, "    chapters:");
		for (const [f, n] of Object.entries(byChapter)) lines.push(`      ${f}: ${n}`);
	}
	void book;
	return lines.join("\n") + "\n";
};

/**
 * Builds the specimen's project in memory (Brief 25 §2, decision 183): a real project in the 0.17 layout (a series, one novel, five chapters,
 * a Codex, a word-count history and some sessions), made with the core's own creation routes, then frozen. The history and the sessions are
 * dated relative to `now`, so today's and the week's figures are never zero.
 */
export async function buildSampleProject(now: Date = new Date()): Promise<SampleProject> {
	const store = new SampleStore();
	const { folderName: book, chapterFilename: first } = await createProject(store, "sample", { seriesTitle: SPECIMEN_SERIES, now });
	const project = await Project.open(store);
	await renameBookTitle(project, book, SPECIMEN_NOVEL);
	// A planned chapter length, so the chapter length bar shows in the specimen: the chapter is about 2,200 words, so the bar is nearly full with some rail showing.
	await writeBookPlannedChapterLength(project, book, SPECIMEN_PLANNED_CHAPTER_LENGTH);
	const chapters = [first];
	for (let i = 1; i < CHAPTERS.length; i++) chapters.push((await createContinuingChapter(project, book, chapters[i - 1])).filename);
	await writeBookChapterOrder(project, book, chapters);
	const words: Record<string, number> = {};
	for (let i = 0; i < chapters.length; i++) {
		await renameChapterTitle(project, book, chapters[i], CHAPTERS[i]);
		const body = i === SPECIMEN_INDEX ? SPECIMEN_CHAPTER_BODY : FILLER.repeat(8 + i * 5);
		store.seed(libraryChapterPath(book, chapters[i]), body);
		await project.refresh(libraryChapterPath(book, chapters[i]));
		words[chapters[i]] = countWords(body);
	}
	for (const note of SPECIMEN_NOTES) {
		const entry = await createCodexNote(project, null, { filename: `${note.name}.md`, content: note.body });
		await setCodexEntryType(project, entry.path, note.type);
	}
	// The history: the last week, shaped plausibly, ending today. The specimen chapter gets most of it.
	const today = todayISOInEngland(now);
	const specimen = chapters[SPECIMEN_INDEX];
	const other = chapters[SPECIMEN_INDEX + 1];
	const days: Record<string, Record<string, number>> = {
		[addDaysISO(today, -6)]: { [specimen]: 640 },
		[addDaysISO(today, -4)]: { [specimen]: 980, [other]: 120 },
		[addDaysISO(today, -3)]: { [specimen]: 410 },
		[addDaysISO(today, -1)]: { [specimen]: 560 },
		[today]: { [specimen]: 240 },
	};
	await project.updateText(bookWordCountFilePath(book), () => yamlHistory(book, words, days));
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
