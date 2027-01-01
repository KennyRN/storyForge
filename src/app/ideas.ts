/**
 * The ideas folder, as the window reaches it (docs/ideas.md): one folder for the whole app, chosen in Rust's own picker. The window is told
 * where it is for display, and names one of its top-level folders to open; it never sends a path to either.
 */
import type { Invoke } from "../backends/tauri";

export interface IdeasLocation {
	/** For display, and to know one place from another. */
	root: string;
	/** With the home folder shortened to `~`. */
	display: string;
	/** False when the folder isn't there (moved, or on a drive that is off). */
	found: boolean;
}

export interface IdeasFolderInfo {
	root: string;
	name: string;
	/** False when changes made by other programs can't be heard of. */
	watching: boolean;
}

export class IdeasAccess {
	constructor(readonly invoke: Invoke) {}

	/** Null until the author has chosen one. */
	async location(): Promise<IdeasLocation | null> {
		return ((await this.invoke("ideas_location")) as IdeasLocation | null) ?? null;
	}
	/** The native picker. It points the app at the folder and moves nothing. Null: cancelled. */
	async pick(): Promise<IdeasLocation | null> {
		return ((await this.invoke("ideas_pick")) as IdeasLocation | null) ?? null;
	}
	/** The names of the folders at its top level. */
	async folders(): Promise<string[]> {
		return (await this.invoke("ideas_folders")) as string[];
	}
	async createFolder(name: string): Promise<void> {
		await this.invoke("ideas_create_folder", { name });
	}
	/** Opens one of them. Save and close everything in the last one first. */
	async useFolder(name: string): Promise<IdeasFolderInfo> {
		return (await this.invoke("ideas_use_folder", { name })) as IdeasFolderInfo;
	}
	async close(): Promise<void> {
		await this.invoke("ideas_close");
	}
	async reveal(path: string): Promise<void> {
		await this.invoke("ideas_reveal", { path });
	}
}
