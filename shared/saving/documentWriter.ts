/**
 * Safe saving, shared by storyForge and documentForge: the single path by which the author's typing reaches a file.
 *
 * An editor opens a **session** for one file. The session holds the raw text last known to be on
 * disk, the body as the author has it, and whether there are unsaved changes; it exposes the body
 * only. Saves are 2 s after the last change, or on a flush; all work on one file (saves and outside
 * changes) runs one at a time. A save writes only if the disk still holds the last-known text,
 * otherwise the disk wins and the author's body goes to a recovery file. Never merge, never
 * overwrite.
 *
 * Which files may be edited, how they are read and written, and where recovery files go are the app's:
 * it gives them as a `DocumentStore` (storyForge's is in `src/core/proseWriter.ts`).
 */
import type { EditOrigin, EditorDocument } from "../editor/document";
import { type ProseShape, decideDiskChange, minimalReplacement, parseProseFile, serialiseProseFile } from "./proseFile";
import type { RecoveryResult } from "./recoveryFile";

export const SAVE_DELAY_MS = 2000;

export type BackupOutcome = { ok: true; path?: string } | { ok: false; error: Error };

export type SaveResult =
	| { kind: "unchanged"; path: string }
	/** `normalizedLineEndings`: the file had mixed line endings and was written in its first style (as in 0.17.1). The interface can mention it once. */
	| { kind: "saved"; path: string; backup?: BackupOutcome; hookErrors?: Error[]; normalizedLineEndings?: boolean }
	/** The disk had changed: it won, the author's body is in `recoveryPath`, the session reloaded. */
	| { kind: "conflict"; path: string; recoveryPath: string; backup?: BackupOutcome; hookErrors?: Error[] }
	/** The write was refused (guard, archived, out of scope): the body is in `recoveryPath`. */
	| { kind: "refused"; path: string; reason: string; recoveryPath: string; backup?: BackupOutcome }
	/** A disk error. `recoveryPath` is set when this was a flush. Otherwise the next save retries. */
	| { kind: "error"; path: string; error: Error; recoveryPath?: string; backup?: BackupOutcome }
	/** The text could not be saved and could not be recovered either. It stays in the session. */
	| { kind: "recovery-failed"; path: string; error: Error; recoveryError: Error; backup?: BackupOutcome };

/**
 * Told every outcome of a save that wrote, tried to write or kept the author's text safely: written (with
 * `backup` failing, or `normalizedLineEndings`), conflict, refused, error (retrying, or recovered when
 * flushed), recovery-failed. Not told "unchanged". It also hears of recovery-failed when an outside change
 * arrived over unsaved text and the copy could not be made. An observer can never change an outcome: what
 * it throws, or rejects with, is caught and logged.
 */
export type SaveObserver = (result: SaveResult) => void | Promise<void>;

/** The author changed a session's text (never a reload from disk). Heard through `DocumentWriter.onAuthorEdit`. */
export interface AuthorEdit<K> {
	session: DocumentSession<K>;
	path: string;
	kind: K;
	/** The body just before the edit and just after it. */
	before: string;
	after: string;
	/** Where the edit came from; an edit with no origin is typing. */
	origin: EditOrigin;
	/** When, in milliseconds (the writer's clock). */
	at: number;
}
export type AuthorEditListener<K> = (edit: AuthorEdit<K>) => void;

/** Sent to the editor when a session's text is replaced from disk. */
export interface ReloadEvent {
	path: string;
	cause: "outside-change" | "conflict";
	/** The body now in the session (the disk's). */
	body: string;
	/** The single edit turning the body the editor held into `body`, or null if they are equal. */
	edit: { from: number; to: number; insert: string } | null;
	/** Where the author's unsaved text went, if there was any. */
	recoveryPath?: string;
}

export type DiskChangeResult =
	| { kind: "ignored" }
	| { kind: "reloaded"; hookErrors?: Error[] }
	| { kind: "recovered-and-reloaded"; recoveryPath: string; hookErrors?: Error[] }
	| { kind: "recovery-failed"; error: Error }
	/** No session was open for the file: the index was refreshed and subscribers ran, or nothing changed. */
	| { kind: "no-session"; changed: boolean; hookErrors?: Error[] };

/** Why a document's text on disk is now different: this writer saved it, or it changed outside. */
export type ChangeCause = "save" | "outside-change";

/**
 * What the app that owns the files gives the writer. `K` is the app's own word for what a file is (storyForge: a chapter or a
 * Codex note). Paths are whatever the app uses, as long as `canonical` and `foldKey` agree about which are the same file.
 */
export interface DocumentStore<K> {
	/** The app's name, for what is said when something goes wrong. */
	readonly appName: string;
	/** The on-disk spelling of a path, or the path as given when no such file is known. */
	canonical(path: string): string;
	/** The same for every spelling of one path (case and Unicode folded). */
	foldKey(path: string): string;
	/**
	 * Whether the file may be edited here: its canonical path and kind, or the reason it may not. Asked when it is opened and again
	 * before every save, so a file that stops being editable is recovered, not written.
	 */
	scope(path: string): { path: string; kind: K } | { refused: string };
	/** The error thrown when a file is refused. */
	refusal(path: string, reason: string): Error;
	read(path: string): Promise<string>;
	/** Compare-then-write: writes only if the file still holds exactly `expected`, with nothing able to come between the two. */
	write(path: string, expected: string, text: string): Promise<"written" | "conflict">;
	/** The reason, when an error from `write` means the file can't be written here at all, or null when it may work next time. */
	refusedBy(error: Error): string | null;
	/** Keeps the author's text in a new recovery file. Never overwrites, and says so if it can't. */
	recover(path: string, kind: K, body: string, now: Date): Promise<RecoveryResult>;
	/** The file's text on disk was just written or re-read: bring the app's own index up to date. */
	refresh(path: string): Promise<unknown>;
	/** After a save or a reload, once the index is up to date. Returns what failed: it can't change the outcome. */
	changed(path: string, kind: K, text: string, cause: ChangeCause): Promise<Error[]>;
	/** A file nobody has open changed on disk. */
	changedUnopened(path: string, diskText: string): Promise<Extract<DiskChangeResult, { kind: "no-session" }>>;
}

export interface Scheduler {
	setTimeout(fn: () => void, ms: number): unknown;
	clearTimeout(handle: unknown): void;
}

export interface DocumentWriterOptions {
	/** Runs before the first save of the session. Resolves even if the backup fails (the outcome is reported). */
	sessionBackup?: () => Promise<BackupOutcome>;
	scheduler?: Scheduler;
	now?: () => Date;
	saveDelayMs?: number;
}

const asError = (e: unknown): Error => (e instanceof Error ? e : new Error(String(e)));

export class DocumentSession<K> implements EditorDocument {
	/** @internal */ lastKnown: string;
	/** @internal */ shape: ProseShape;
	/** @internal */ savedBody: string;
	/** @internal */ current: string;
	/** @internal */ timer: unknown = undefined;
	/** @internal */ inFlight: string | null = null;
	/** @internal */ recovered: { body: string; path: string } | null = null;
	/** @internal */ listeners = new Set<(e: ReloadEvent) => void>();
	/** @internal */ saveListeners = new Set<SaveObserver>();
	/** @internal */ closed = false;
	/** @internal False when rebuilding the file from its parts would not give back exactly the bytes read (mixed line endings). */
	lossless = true;

	constructor(
		private readonly writer: DocumentWriter<K>,
		readonly path: string,
		readonly kind: K,
		text: string,
	) {
		this.lastKnown = text;
		const parsed = parseProseFile(text);
		this.shape = parsed.shape;
		this.savedBody = parsed.body;
		this.current = parsed.body;
		this.lossless = serialiseProseFile(parsed.shape, parsed.body) === text;
	}

	/** The body as the author has it (line breaks are "\n"). The frontmatter is never exposed. */
	get body(): string {
		return this.current;
	}
	get dirty(): boolean {
		return this.current !== this.savedBody;
	}

	/** The author changed the body. Starts (or restarts) the save delay. `origin` says where the edit came from (typing when omitted). */
	setBody(body: string, origin: EditOrigin = "type"): void {
		if (this.closed) throw this.writer.store.refusal(this.path, "the session is closed");
		const before = this.current;
		this.current = body;
		this.writer.noteEdited(this);
		this.writer.noteAuthorEdit(this, before, body, origin);
	}

	/** Called when the editor's text is replaced from disk. Returns an unsubscribe function. */
	onReload(listener: (e: ReloadEvent) => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Hears every save outcome (timed saves included), so the interface can say so when it matters. Returns an unsubscribe function. */
	onSaveResult(listener: SaveObserver): () => void {
		this.saveListeners.add(listener);
		return () => this.saveListeners.delete(listener);
	}

	/** Saves now, if there is anything to save. */
	save(): Promise<SaveResult> {
		return this.writer.saveSession(this, false);
	}

	/** Flushes (saving or recovering), then closes the session. */
	close(): Promise<SaveResult> {
		return this.writer.closeSession(this);
	}
}

export class DocumentWriter<K> {
	private readonly sessions = new Map<string, DocumentSession<K>>();
	private readonly opening = new Map<string, Promise<DocumentSession<K>>>();
	private readonly chains = new Map<string, Promise<unknown>>();
	private backupAttempt: Promise<BackupOutcome> | null = null;
	private backupReported = false;
	private readonly scheduler: Scheduler;
	protected readonly now: () => Date;
	private readonly delay: number;

	constructor(
		/** @internal */ readonly store: DocumentStore<K>,
		private readonly options: DocumentWriterOptions = {},
	) {
		this.scheduler = options.scheduler ?? {
			setTimeout: (fn, ms) => setTimeout(fn, ms),
			clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
		};
		this.now = options.now ?? (() => new Date());
		this.delay = options.saveDelayMs ?? SAVE_DELAY_MS;
	}

	private readonly editListeners = new Set<AuthorEditListener<K>>();

	/**
	 * Hears every edit the author makes through `DocumentSession.setBody`: never a reload from disk, a link rewrite,
	 * reconciliation or a recovery. Like `onSaveResult` it can never change a write's outcome: whatever a listener
	 * throws is caught and logged. Returns an unsubscribe function.
	 */
	onAuthorEdit(listener: AuthorEditListener<K>): () => void {
		this.editListeners.add(listener);
		return () => this.editListeners.delete(listener);
	}

	/** @internal */
	noteAuthorEdit(session: DocumentSession<K>, before: string, after: string, origin: EditOrigin): void {
		if (this.editListeners.size === 0) return;
		const edit: AuthorEdit<K> = { session, path: session.path, kind: session.kind, before, after, origin, at: this.now().getTime() };
		for (const l of this.editListeners) {
			try {
				l(edit);
			} catch (err) {
				console.error(`${this.store.appName}: an author-edit listener failed`, err);
			}
		}
	}

	// ----------------------------------------------------------------------------- sessions

	/** The open session for `path`, if any. */
	session(path: string): DocumentSession<K> | undefined {
		return this.sessions.get(this.key(path));
	}

	openSessions(): DocumentSession<K>[] {
		return [...this.sessions.values()];
	}

	/** Opens a session, or returns the one already open for the file (one file, one session). */
	async open(path: string): Promise<DocumentSession<K>> {
		const key = this.key(path);
		const existing = this.sessions.get(key);
		if (existing) return existing;
		const pending = this.opening.get(key);
		if (pending) return pending;
		const run = this.openNew(path, key).finally(() => this.opening.delete(key));
		this.opening.set(key, run);
		return run;
	}

	private async openNew(path: string, key: string): Promise<DocumentSession<K>> {
		const scope = this.store.scope(path);
		if ("refused" in scope) throw this.store.refusal(path, scope.refused);
		const text = await this.store.read(scope.path);
		const session = new DocumentSession<K>(this, scope.path, scope.kind, text);
		this.sessions.set(key, session);
		return session;
	}

	private key(path: string): string {
		return this.store.foldKey(this.store.canonical(path));
	}

	// ------------------------------------------------------------------------------ saving

	/** @internal */
	noteEdited(session: DocumentSession<K>): void {
		this.cancelTimer(session);
		session.timer = this.scheduler.setTimeout(() => {
			session.timer = undefined;
			void this.saveSession(session, false);
		}, this.delay);
	}

	private cancelTimer(session: DocumentSession<K>): void {
		if (session.timer !== undefined) this.scheduler.clearTimeout(session.timer);
		session.timer = undefined;
	}

	/**
	 * Saves every session with unsaved text now, and resolves once all of it is on disk or in a
	 * recovery file. Anything that can't be saved here is recovered rather than retried: a flush is
	 * the last chance before the editor goes away.
	 */
	async flushAll(): Promise<SaveResult[]> {
		const dirty = [...this.sessions.values()].filter((s) => s.dirty);
		for (const s of dirty) this.cancelTimer(s);
		return Promise.all(dirty.map((s) => this.saveSession(s, true)));
	}

	/** @internal */
	async closeSession(session: DocumentSession<K>): Promise<SaveResult> {
		this.cancelTimer(session);
		const result = await this.saveSession(session, true);
		session.closed = true;
		session.listeners.clear();
		session.saveListeners.clear();
		const key = this.key(session.path);
		if (this.sessions.get(key) === session) this.sessions.delete(key);
		return result;
	}

	/** Closes every session after flushing them. Anything unsaved has been saved or recovered. */
	async closeAll(): Promise<SaveResult[]> {
		const results = await Promise.all([...this.sessions.values()].map((s) => this.closeSession(s)));
		return results;
	}

	/** @internal */
	async saveSession(session: DocumentSession<K>, flush: boolean): Promise<SaveResult> {
		this.cancelTimer(session);
		const result = await this.enqueue(session.path, () => this.save(session, flush));
		if (result.kind !== "unchanged") this.observe(session, result);
		return result;
	}

	/** Tells the session's save observers. Never throws and never waits: an observer cannot change an outcome. */
	private observe(session: DocumentSession<K>, result: SaveResult): void {
		for (const listener of [...session.saveListeners]) {
			try {
				void Promise.resolve(listener(result)).catch((e) => console.error(`${this.store.appName}: a save observer failed`, e));
			} catch (e) {
				console.error(`${this.store.appName}: a save observer failed`, e);
			}
		}
	}

	private enqueue<T>(path: string, task: () => Promise<T>): Promise<T> {
		const key = this.store.foldKey(path);
		const prev = this.chains.get(key) ?? Promise.resolve();
		const run = prev.then(task, task);
		const settled = run.then(
			() => undefined,
			() => undefined,
		);
		this.chains.set(key, settled);
		void settled.then(() => {
			if (this.chains.get(key) === settled) this.chains.delete(key);
		});
		return run;
	}

	private async ensureBackup(): Promise<BackupOutcome | undefined> {
		const make = this.options.sessionBackup;
		if (!make) return undefined;
		if (!this.backupAttempt) {
			this.backupAttempt = make().catch((e): BackupOutcome => ({ ok: false, error: asError(e) }));
		}
		const outcome = await this.backupAttempt;
		if (this.backupReported) return undefined;
		this.backupReported = true;
		return outcome;
	}

	private async recover(session: DocumentSession<K>, body: string): Promise<{ ok: true; path: string } | { ok: false; error: Error }> {
		if (session.recovered && session.recovered.body === body) return { ok: true, path: session.recovered.path };
		const result = await this.store.recover(session.path, session.kind, body, this.now());
		if (result.ok) session.recovered = { body, path: result.path };
		return result;
	}

	private async save(session: DocumentSession<K>, flush: boolean): Promise<SaveResult> {
		const path = session.path;
		if (!session.dirty) return { kind: "unchanged", path };
		const body = session.current;

		// Out of scope since the session opened (archived, deleted, ...): recover, don't write.
		const scope = this.store.scope(path);
		if ("refused" in scope) return this.refused(session, body, scope.refused);

		const backup = await this.ensureBackup();
		const next = serialiseProseFile(session.shape, body);
		session.inFlight = next;
		try {
			const outcome = await this.store.write(path, session.lastKnown, next);
			if (outcome === "conflict") {
				const disk = await this.store.read(path);
				const rec = await this.recover(session, body);
				if (!rec.ok) return { kind: "recovery-failed", path, error: new Error(`the file changed outside ${this.store.appName}`), recoveryError: rec.error, backup };
				const hookErrors = await this.reload(session, disk, "conflict", rec.path);
				return { kind: "conflict", path, recoveryPath: rec.path, backup, ...(hookErrors.length ? { hookErrors } : {}) };
			}
			const normalised = !session.lossless;
			session.lossless = true;
			session.lastKnown = next;
			session.savedBody = body;
			session.recovered = null;
			await this.store.refresh(path);
			if (session.dirty) this.noteEdited(session); // typed while saving
			const hookErrors = await this.store.changed(path, session.kind, next, "save");
			return { kind: "saved", path, backup, ...(hookErrors.length ? { hookErrors } : {}), ...(normalised ? { normalizedLineEndings: true } : {}) };
		} catch (err) {
			const error = asError(err);
			const reason = this.store.refusedBy(error);
			if (reason !== null) return this.refused(session, body, reason, backup);
			if (!flush) return { kind: "error", path, error, backup };
			const rec = await this.recover(session, body);
			if (!rec.ok) return { kind: "recovery-failed", path, error, recoveryError: rec.error, backup };
			return { kind: "error", path, error, recoveryPath: rec.path, backup };
		} finally {
			session.inFlight = null;
		}
	}

	private async refused(session: DocumentSession<K>, body: string, reason: string, backup?: BackupOutcome): Promise<SaveResult> {
		const rec = await this.recover(session, body);
		if (!rec.ok) return { kind: "recovery-failed", path: session.path, error: new Error(reason), recoveryError: rec.error, backup };
		return { kind: "refused", path: session.path, reason, recoveryPath: rec.path, backup };
	}

	// ------------------------------------------------------------------ changes made outside

	/**
	 * "This file's text on disk is now `diskText`." Called by the app's watcher.
	 * Ports 0.17.1's decision: the writer's own echo or no change is ignored; no unsaved changes
	 * reloads; unsaved changes are recovered, then reloaded. If recovery fails nothing is reloaded.
	 */
	onDiskChanged(path: string, diskText: string): Promise<DiskChangeResult> {
		const session = this.session(path);
		const canonical = this.store.canonical(path);
		return this.enqueue(canonical, async (): Promise<DiskChangeResult> => {
			if (!session || session.closed) return this.store.changedUnopened(canonical, diskText);
			const action = decideDiskChange({ disk: diskText, knownDisk: session.lastKnown, inFlight: session.inFlight, dirty: session.dirty });
			if (action === "ignore") return { kind: "ignored" };
			if (action === "recover-then-reload") {
				const rec = await this.recover(session, session.current);
				if (!rec.ok) {
					this.observe(session, { kind: "recovery-failed", path: session.path, error: new Error(`the file changed outside ${this.store.appName}`), recoveryError: rec.error });
					return { kind: "recovery-failed", error: rec.error };
				}
				this.cancelTimer(session);
				const hookErrors = await this.reload(session, diskText, "outside-change", rec.path);
				return { kind: "recovered-and-reloaded", recoveryPath: rec.path, ...(hookErrors.length ? { hookErrors } : {}) };
			}
			this.cancelTimer(session);
			const hookErrors = await this.reload(session, diskText, "outside-change");
			return { kind: "reloaded", ...(hookErrors.length ? { hookErrors } : {}) };
		});
	}

	private async reload(session: DocumentSession<K>, disk: string, cause: ReloadEvent["cause"], recoveryPath?: string): Promise<Error[]> {
		const before = session.current;
		const parsed = parseProseFile(disk);
		session.lastKnown = disk;
		session.lossless = serialiseProseFile(parsed.shape, parsed.body) === disk;
		session.shape = parsed.shape;
		session.savedBody = parsed.body;
		session.current = parsed.body;
		await this.store.refresh(session.path);
		const event: ReloadEvent = { path: session.path, cause, body: parsed.body, edit: minimalReplacement(before, parsed.body), ...(recoveryPath ? { recoveryPath } : {}) };
		for (const l of [...session.listeners]) {
			try {
				l(event);
			} catch {
				/* an editor's listener failing must not stop the reload */
			}
		}
		return this.store.changed(session.path, session.kind, disk, "outside-change");
	}
}
