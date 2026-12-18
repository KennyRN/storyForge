import { BackendError, type Backend, type ScanEntry, type Stat, type TempLeftover } from "../../core/backend/types";

/**
 * The theme mode's sample project's store (Brief 25, decision 183): an in-memory Backend that is built once, while the sample is made, and
 * then **frozen**. A frozen store refuses every write by throwing (so a wrong route is caught by a test, never silently accepted), and keeps
 * a list of what it refused. Nothing here touches the disk, and nothing is ever read from one. Small and purpose-made: the test helpers
 * under `test/` are not reused.
 */
export class SampleStore implements Backend {
	private files = new Map<string, string | Uint8Array>();
	private folders = new Set<string>();
	private clock = 1;
	private frozen = false;
	/** Every write attempted after the store was frozen, as "op:path". Empty means nothing ever reached the store. */
	readonly refused: string[] = [];

	/** From now on every write throws. */
	freeze(): void {
		this.frozen = true;
	}

	/**
	 * Puts a file's text in place while the sample is being built, below the write guard: the guard (rightly) refuses any route that writes
	 * chapter prose, and the specimen's chapters are the one place prose is placed by the app itself. Refused once the store is frozen.
	 */
	seed(path: string, content: string): void {
		this.guardWrite("seed", path);
		this.clock++;
		this.setFile(path, content);
	}

	private guardWrite(op: string, path: string): void {
		if (!this.frozen) return;
		this.refused.push(`${op}:${path}`);
		throw new BackendError("EACCES", "The theme mode's sample is read-only.", path);
	}

	private addFolder(path: string): void {
		const parts = path.split("/");
		for (let i = 1; i <= parts.length; i++) this.folders.add(parts.slice(0, i).join("/"));
	}

	private setFile(path: string, content: string | Uint8Array): void {
		const parts = path.split("/");
		for (let i = 1; i < parts.length; i++) this.folders.add(parts.slice(0, i).join("/"));
		this.files.set(path, content);
	}

	async *scan(dir?: string): AsyncIterable<ScanEntry> {
		const prefix = dir ? dir + "/" : "";
		for (const f of [...this.folders].sort()) if (!dir || f.startsWith(prefix)) yield { path: f, kind: "folder", size: 0, mtimeMs: this.clock };
		for (const [p, c] of [...this.files].sort(([a], [b]) => (a < b ? -1 : 1))) if (!dir || p.startsWith(prefix)) yield { path: p, kind: "file", size: c.length, mtimeMs: this.clock };
	}

	async stat(path: string): Promise<Stat | null> {
		const c = this.files.get(path);
		if (c !== undefined) return { kind: "file", size: c.length, mtimeMs: this.clock };
		if (this.folders.has(path)) return { kind: "folder", size: 0, mtimeMs: this.clock };
		return null;
	}

	async readText(path: string): Promise<string> {
		const c = this.files.get(path);
		if (c === undefined) throw new BackendError("ENOENT", `no such file: ${path}`, path);
		return typeof c === "string" ? c : new TextDecoder().decode(c);
	}

	async readBinary(path: string): Promise<Uint8Array> {
		const c = this.files.get(path);
		if (c === undefined) throw new BackendError("ENOENT", `no such file: ${path}`, path);
		return typeof c === "string" ? new TextEncoder().encode(c) : c;
	}

	async writeText(path: string, text: string): Promise<void> {
		this.guardWrite("writeText", path);
		this.clock++;
		this.setFile(path, text);
	}

	async writeBinary(path: string, data: Uint8Array): Promise<void> {
		this.guardWrite("writeBinary", path);
		this.clock++;
		this.setFile(path, data);
	}

	async writeTextIfUnchanged(path: string, expected: string, text: string): Promise<"written" | "conflict"> {
		this.guardWrite("writeTextIfUnchanged", path);
		const c = this.files.get(path);
		if (c === undefined) throw new BackendError("ENOENT", `no such file: ${path}`, path);
		if ((typeof c === "string" ? c : new TextDecoder().decode(c)) !== expected) return "conflict";
		this.clock++;
		this.setFile(path, text);
		return "written";
	}

	async createFile(path: string, content: string | Uint8Array): Promise<void> {
		this.guardWrite("createFile", path);
		if (this.files.has(path) || this.folders.has(path)) throw new BackendError("EEXIST", `exists: ${path}`, path);
		this.clock++;
		this.setFile(path, content);
	}

	async createFolder(path: string): Promise<void> {
		this.guardWrite("createFolder", path);
		this.addFolder(path);
	}

	async rename(from: string, to: string): Promise<void> {
		this.guardWrite("rename", `${from}->${to}`);
		if (this.files.has(to) || this.folders.has(to)) throw new BackendError("EEXIST", `exists: ${to}`, to);
		const c = this.files.get(from);
		if (c !== undefined) {
			this.files.delete(from);
			this.setFile(to, c);
			return;
		}
		if (!this.folders.has(from)) throw new BackendError("ENOENT", `no such path: ${from}`, from);
		for (const f of [...this.folders]) if (f === from || f.startsWith(from + "/")) (this.folders.delete(f), this.addFolder(to + f.slice(from.length)));
		for (const [p, content] of [...this.files]) if (p.startsWith(from + "/")) (this.files.delete(p), this.setFile(to + p.slice(from.length), content));
	}

	async retire(path: string): Promise<string> {
		this.guardWrite("retire", path);
		const target = ".trash/" + path;
		await this.rename(path, target);
		return target;
	}

	async listTempLeftovers(): Promise<TempLeftover[]> {
		return [];
	}

	async removeTemp(path: string): Promise<void> {
		this.guardWrite("removeTemp", path);
	}
}
