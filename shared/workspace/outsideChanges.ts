/** Changes other programs make in the open folder: taken into the list and the open documents. Used by documentForge and Ideas. */
import type { DocumentFolder } from "../folder/documentFolder";
import { type FolderBackend, FolderError } from "../folder/folderBackend";
import { foldKey } from "../pathRules";
import { type EditorPanels, SLOTS } from "./editorPanels";

export interface OpenFolder {
	folder: DocumentFolder;
	backend: FolderBackend;
}

export interface WatchBatch {
	paths: string[];
	rescan: boolean;
}

export interface OutsideChangesOptions {
	/** The folder open now, by identity: a batch still being taken in when it changes is dropped. */
	current(): OpenFolder | null;
	panels: EditorPanels;
	/** The listing was read again. */
	relisted(): void;
	appName: string;
}

/** A file that is saved by being deleted and written again is missing for a moment: this long, and it is really gone. */
const GONE_AFTER_MS = 1000;

/** Returns what to call with each batch. Batches are taken in one at a time. */
export function followOutsideChanges({ current, panels, relisted, appName }: OutsideChangesOptions): (batch: WatchBatch) => void {
	let batches: Promise<void> = Promise.resolve();

	async function take(batch: WatchBatch): Promise<void> {
		const at = current();
		if (!at) return;
		await at.folder.relist();
		if (at !== current()) return;
		relisted();
		const changed = new Set(batch.paths.map(foldKey));
		for (const slot of SLOTS) {
			const path = panels.pathIn(slot);
			if (!path) continue;
			const listed = at.folder.entries().some((e) => foldKey(e.path) === foldKey(path));
			if (listed && !batch.rescan && !changed.has(foldKey(path))) continue;
			try {
				await at.folder.writer.onDiskChanged(path, await at.backend.read(path));
			} catch (e) {
				if (e instanceof FolderError && e.code === "ENOENT") void checkGone(at, path);
				else console.error(`${appName}: a changed document could not be read`, e);
			}
		}
	}

	async function checkGone(at: OpenFolder, path: string): Promise<void> {
		await new Promise((resolve) => setTimeout(resolve, GONE_AFTER_MS));
		if (at !== current()) return;
		try {
			await at.folder.writer.onDiskChanged(path, await at.backend.read(path));
		} catch (e) {
			if (!(e instanceof FolderError && e.code === "ENOENT") || at !== current()) return;
			await at.folder.relist();
			await panels.vanished(path);
			relisted();
		}
	}

	return (batch) => {
		batches = batches.then(() => take(batch)).catch((e) => console.error(`${appName}: a change outside could not be taken in`, e));
	};
}
