/**
 * storyForge's side of the prose writer (docs/safety-core.md §3; decision 19): which files the author's typing may reach, and what
 * follows a save. The sessions, the save delay, the conflicts and the recovery are the shared `DocumentWriter`
 * (`shared/saving/documentWriter.ts`). This is the only module that calls `proseWrite` (test/architecture.test.ts).
 */
import { type AuthorEdit as SharedAuthorEdit, type DocumentSession, type DocumentStore, DocumentWriter, type DocumentWriterOptions } from "../../shared/saving/documentWriter";
import { ForbiddenWriteError } from "./backend/guard";
import { BackendError } from "./backend/types";
import { readBookFrontmatter } from "./book";
import { updateChapterFingerprint } from "./chapterSidecar";
import { isCodexNoteArchived } from "./codex";
import { extractFingerprint } from "./fingerprint";
import { sha256Text } from "./hash";
import { recordChapterEdit } from "./history";
import { foldKey } from "./pathRules";
import { bookFolderNameFromChapterPath, chapterFilenameFromPath, isCodexNotePath, isLibraryChapterPath } from "./paths";
import type { Project } from "./project";
import { recoverChapterText, recoverCodexText } from "./recovery";

export { SAVE_DELAY_MS } from "../../shared/saving/documentWriter";
export type { BackupOutcome, DiskChangeResult, ReloadEvent, SaveObserver, SaveResult, Scheduler } from "../../shared/saving/documentWriter";

/** Why a file can't be opened for, or saved from, the prose writer. */
export class ProseRefused extends Error {
	constructor(
		public readonly path: string,
		public readonly reason: string,
	) {
		super(`Story Studio won't edit "${path}": ${reason}`);
		this.name = "ProseRefused";
	}
}

export type ProseKind = "chapter" | "codex";
export type ProseSession = DocumentSession<ProseKind>;
export type AuthorEdit = SharedAuthorEdit<ProseKind>;
export type AuthorEditListener = (edit: AuthorEdit) => void;

/** The "chapter changed" seam: runs after every successful chapter save and every reload from an outside change. */
export interface ChapterChange {
	path: string;
	bookFolderName: string;
	filename: string;
	/** The file's whole text now. */
	text: string;
	cause: "save" | "outside-change";
}
export type ChapterChangeListener = (change: ChapterChange) => void | Promise<void>;

export interface ProseWriterOptions extends DocumentWriterOptions {
	/** Register the built-in subscribers (fingerprint sidecar, word-count history). Default true. */
	builtinSubscribers?: boolean;
	/** Nothing may be written into the project: every file is refused. */
	readOnly?: boolean;
}

const asError = (e: unknown): Error => (e instanceof Error ? e : new Error(String(e)));

/** The files the author's typing may reach (chapters and Codex notes that aren't archived), and how storyForge reads, writes and recovers them. */
function proseStore(project: Project, options: ProseWriterOptions, subscribers: readonly ChapterChangeListener[]): DocumentStore<ProseKind> {
	/**
	 * Null-safe scope check: returns the file's kind when the prose writer may edit it, or the reason
	 * it may not. Archived chapters and Codex notes, `notes/`, and anything else are refused.
	 */
	const scope = (path: string): { path: string; kind: ProseKind } | { refused: string } => {
		if (options.readOnly) return { refused: "the project is open read-only (it was made by a newer Story Studio)" };
		if (project.isPlaceholder(path)) return { refused: "the file is stored in iCloud and has not been downloaded yet" };
		const entry = project.entry(path);
		if (!entry || entry.kind !== "file") return { refused: "the file doesn't exist" };
		const p = entry.path;
		if (entry.collision) return { refused: "another file has the same name apart from capitalisation" };
		if (isLibraryChapterPath(p)) {
			const book = bookFolderNameFromChapterPath(p) as string;
			const filename = chapterFilenameFromPath(p) as string;
			let archived: boolean;
			try {
				archived = readBookFrontmatter(project, book)?.archive.includes(filename) ?? false;
			} catch {
				return { refused: "its book's details can't be read, so it can't be checked whether the chapter is archived" };
			}
			return archived ? { refused: "the chapter is archived (archived chapters are read-only until un-archived)" } : { path: p, kind: "chapter" };
		}
		if (isCodexNotePath(p)) {
			let archived: boolean;
			try {
				archived = isCodexNoteArchived(project, p);
			} catch {
				return { refused: "the Codex details can't be read, so it can't be checked whether the note is archived" };
			}
			return archived ? { refused: "the Codex note is archived (archived notes are read-only until un-archived)" } : { path: p, kind: "codex" };
		}
		return { refused: "only chapters and Codex notes are edited here" };
	};

	const chapterChanged = async (path: string, text: string, cause: ChapterChange["cause"]): Promise<Error[]> => {
		const change: ChapterChange = {
			path,
			bookFolderName: bookFolderNameFromChapterPath(path) as string,
			filename: chapterFilenameFromPath(path) as string,
			text,
			cause,
		};
		const errors: Error[] = [];
		for (const subscriber of [...subscribers]) {
			try {
				await subscriber(change);
			} catch (err) {
				errors.push(asError(err));
			}
		}
		return errors;
	};

	return {
		appName: "Story Studio",
		canonical: (path) => project.entry(path)?.path ?? path,
		foldKey,
		scope,
		refusal: (path, reason) => new ProseRefused(path, reason),
		read: (path) => project.readText(path),
		write: (path, expected, text) => project.fs.proseWrite(path, expected, text),
		refusedBy: (error) => {
			if (error instanceof ForbiddenWriteError) return error.reason;
			if (error instanceof BackendError && error.code === "ENOENT") return "the file no longer exists";
			return null;
		},
		recover: (path, kind, body, now) => {
			const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/i, "");
			return kind === "chapter" ? recoverChapterText(project, bookFolderNameFromChapterPath(path) as string, name, body, now) : recoverCodexText(project, name, body, now);
		},
		refresh: (path) => project.refresh(path),
		changed: (path, kind, text, cause) => (kind === "chapter" ? chapterChanged(path, text, cause) : Promise.resolve([])),
		changedUnopened: async (path, diskText) => {
			const entry = project.entry(path);
			if (!entry || entry.kind !== "file") return { kind: "no-session", changed: false };
			const kind = isLibraryChapterPath(entry.path) ? "chapter" : isCodexNotePath(entry.path) ? "codex" : null;
			if (!kind) return { kind: "no-session", changed: false };
			if (entry.hash === sha256Text(diskText)) return { kind: "no-session", changed: false };
			await project.refresh(entry.path);
			const hookErrors = kind === "chapter" ? await chapterChanged(entry.path, diskText, "outside-change") : [];
			return { kind: "no-session", changed: true, ...(hookErrors.length ? { hookErrors } : {}) };
		},
	};
}

export class ProseWriter extends DocumentWriter<ProseKind> {
	private readonly subscribers: ChapterChangeListener[];

	constructor(project: Project, options: ProseWriterOptions = {}) {
		const subscribers: ChapterChangeListener[] = [];
		super(proseStore(project, options, subscribers), options);
		this.subscribers = subscribers;
		if (options.builtinSubscribers !== false) {
			subscribers.push(async (c) => {
				await updateChapterFingerprint(project, c.bookFolderName, c.filename, extractFingerprint(c.text));
				await recordChapterEdit(project, c.bookFolderName, c.filename, project.wordCount(c.path), this.now());
			});
		}
	}

	/** Adds a subscriber to the "chapter changed" seam. Returns an unsubscribe function. */
	onChapterChanged(listener: ChapterChangeListener): () => void {
		this.subscribers.push(listener);
		return () => {
			const i = this.subscribers.indexOf(listener);
			if (i >= 0) this.subscribers.splice(i, 1);
		};
	}
}
