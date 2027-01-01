/**
 * An open folder: what is in it, and the one writer for its documents. Any folder will do, and opening one writes nothing.
 *
 * Saving is the shared `DocumentWriter` (`shared/saving/`), so documentForge saves exactly as storyForge does: the save delay,
 * compare-then-write, the disk winning a conflict, and the author's text going to a recovery file. What is said here is only which
 * files may be edited and where recovery files go.
 */
import { baseName, foldKey, parentOf } from "../../shared/pathRules";
import { type DocumentStore, DocumentWriter, type DocumentWriterOptions } from "../../shared/saving/documentWriter";
import { createFirstFree, recoveryName } from "../../shared/saving/recoveryFile";
import { type FolderBackend, type FolderEntry, FolderError } from "./folderBackend";
import { editRefusal, RECOVERY_ROOT } from "./folderGuard";

/** Why a document can't be opened for editing. */
export class DocumentRefused extends Error {
	constructor(
		public readonly path: string,
		public readonly reason: string,
	) {
		super(`documentForge won't edit "${path}": ${reason}`);
		this.name = "DocumentRefused";
	}
}

export class DocumentFolder {
	readonly writer: DocumentWriter<"document">;
	private byKey = new Map<string, FolderEntry[]>();
	private listed: readonly FolderEntry[] = [];
	private cutShort = false;

	private constructor(
		private readonly backend: FolderBackend,
		options: DocumentWriterOptions,
	) {
		this.writer = new DocumentWriter(this.store(), options);
	}

	static async open(backend: FolderBackend, options: DocumentWriterOptions = {}): Promise<DocumentFolder> {
		const folder = new DocumentFolder(backend, options);
		await folder.relist();
		return folder;
	}

	/** Reads the listing again. Open documents are not touched. */
	async relist(): Promise<void> {
		const { entries, truncated } = await this.backend.list();
		const byKey = new Map<string, FolderEntry[]>();
		for (const e of entries) {
			const same = byKey.get(foldKey(e.path));
			if (same) same.push(e);
			else byKey.set(foldKey(e.path), [e]);
		}
		this.listed = entries;
		this.byKey = byKey;
		this.cutShort = truncated;
	}

	/** Every folder and markdown document, each folder before what is in it. */
	entries(): readonly FolderEntry[] {
		return this.listed;
	}

	/** A picture one of the documents shows. */
	readImage(path: string): Promise<Uint8Array> {
		return this.backend.readImage(path);
	}

	/** The folder holds more than is listed. */
	get truncated(): boolean {
		return this.cutShort;
	}

	/** Makes an empty document or a folder, and lists it. */
	async create(kind: "file" | "folder", path: string): Promise<void> {
		await this.backend.create(kind, path);
		await this.relist();
	}

	/** Why the document can't be edited, or null when it can. */
	refusal(path: string): string | null {
		const rule = editRefusal(path);
		if (rule !== null) return rule;
		const same = this.byKey.get(foldKey(path)) ?? [];
		if (same.length > 1) return "another file has the same name apart from capitalisation";
		if (same[0]?.kind !== "file") return "the file doesn't exist";
		if (same[0].placeholder) return "the file is stored in iCloud and has not been downloaded yet";
		return null;
	}

	private canonical(path: string): string {
		const same = this.byKey.get(foldKey(path)) ?? [];
		return same.length === 1 ? same[0].path : path;
	}

	private store(): DocumentStore<"document"> {
		return {
			appName: "documentForge",
			canonical: (path) => this.canonical(path),
			foldKey,
			scope: (path) => {
				const refused = this.refusal(path);
				return refused === null ? { path: this.canonical(path), kind: "document" } : { refused };
			},
			refusal: (path, reason) => new DocumentRefused(path, reason),
			read: (path) => this.backend.read(path),
			write: (path, expected, text) => this.backend.save(path, expected, text),
			refusedBy: (error) => {
				if (!(error instanceof FolderError)) return null;
				if (error.code === "FORBIDDEN") return error.message;
				return error.code === "ENOENT" ? "the file no longer exists" : null;
			},
			// Beside the document's own folders, so two files called README.md stay apart: `_df-recovery/docs/plan 2026-12-31 093000.md`.
			recover: (path, _kind, body, now) => {
				const dir = parentOf(path);
				const name = baseName(path).replace(/\.(md|markdown)$/i, "");
				return createFirstFree(
					(n) => recoveryName(dir ? `${RECOVERY_ROOT}/${dir}` : RECOVERY_ROOT, name, now, n),
					(to) => this.backend.createRecovery(to, body),
					(e) => e instanceof FolderError && e.code === "EEXIST",
				);
			},
			// The listing holds names, not text, so a changed document changes nothing in it.
			refresh: () => Promise.resolve(),
			changed: () => Promise.resolve([]),
			changedUnopened: () => Promise.resolve({ kind: "no-session", changed: false }),
		};
	}
}
