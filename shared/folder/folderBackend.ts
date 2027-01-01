/**
 * The disk, as an open folder's window sees it: narrow commands over that folder (`src-tauri/fs/src/folder.rs`). Used by documentForge
 * and by Story Studio's ideas. `invoke` is Tauri's in the app and a bridge to the same Rust code in the tests.
 */
import { checkFolderGuard, type FolderOp } from "./folderGuard";

export interface FolderEntry {
	/** Relative to the folder, with "/", in the on-disk spelling. */
	path: string;
	kind: "file" | "folder";
	size: number;
	mtimeMs: number;
	/** In iCloud and not downloaded yet. */
	placeholder?: boolean;
}

export interface FolderListing {
	entries: FolderEntry[];
	/** The folder holds more than is listed. */
	truncated: boolean;
}

/** `FORBIDDEN`: the rules refuse it. The rest are the file system's. */
export class FolderError extends Error {
	constructor(
		public readonly code: string,
		message: string,
		public readonly path?: string,
	) {
		super(message);
		this.name = "FolderError";
	}
}

export type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

export interface FolderBackendOptions {
	/** Another program wrote into the old version just after it was replaced; what it wrote was kept at `recoveryPath`. */
	onLateWriteRecovery?: (path: string, recoveryPath: string) => void;
	/** Whose rules apply. Rust checks its own again, whatever is given here. Default: documentForge's. */
	guard?: (op: FolderOp) => string | null;
}

function asFolderError(err: unknown): Error {
	if (err instanceof Error) return err;
	const e = (typeof err === "object" && err !== null ? err : { message: String(err) }) as { code?: string; message?: string; path?: string | null };
	return new FolderError(e.code ?? "UNKNOWN", e.message ?? "unknown error", e.path ?? undefined);
}

export class FolderBackend {
	constructor(
		private readonly invoke: Invoke,
		private readonly options: FolderBackendOptions = {},
	) {}

	private async call<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
		try {
			return (await this.invoke(cmd, { args })) as T;
		} catch (err) {
			throw asFolderError(err);
		}
	}

	private assertAllowed(op: FolderOp): void {
		const reason = (this.options.guard ?? checkFolderGuard)(op);
		if (reason !== null) throw new FolderError("FORBIDDEN", reason, op.path);
	}

	/** Every folder and markdown document. Reads only. */
	list(): Promise<FolderListing> {
		return this.call("list_documents");
	}
	read(path: string): Promise<string> {
		return this.call("read_document", { path });
	}
	/** Compare-then-write: writes only if the file still holds exactly `expected`. */
	async save(path: string, expected: string, text: string): Promise<"written" | "conflict"> {
		this.assertAllowed({ op: "prose-write", path });
		const r = await this.call<{ outcome: "written" | "conflict"; lateWriteRecovery?: string }>("save_document", { path, expected, text });
		if (r.lateWriteRecovery) this.options.onLateWriteRecovery?.(path, r.lateWriteRecovery);
		return r.outcome;
	}
	/** Fails with EEXIST if the name is taken. */
	async createRecovery(path: string, text: string): Promise<void> {
		this.assertAllowed({ op: "recovery-create", path });
		await this.call("create_recovery", { path, text });
	}
	/** A new, empty document. Fails with EEXIST if the name is taken. Only an ideas folder allows it. */
	async createDocument(path: string): Promise<void> {
		this.assertAllowed({ op: "create-file", path });
		await this.call("create_document", { path });
	}
}
