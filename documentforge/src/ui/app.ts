import "./theme/index.css";
import { button } from "../../../shared/kit/button";
import { el, fill } from "../../../shared/kit/dom";
import { installInputMode } from "../../../shared/kit/inputMode";
import { mountNotices, NoticeCenter } from "../../../shared/kit/notices";
import { installScrollIndicator } from "../../../shared/kit/scrollIndicator";
import { baseName, foldKey } from "../../../shared/pathRules";
import { DocumentFolder } from "../documentFolder";
import { FolderBackend, FolderError, type Invoke } from "../folderBackend";
import { EditorPanels, SLOTS, type Slot } from "./editorPanels";
import { FileTree } from "./fileTree";
import { icon } from "./icons";
import { defaultWidths, divider, fitWidths, type Widths } from "./layout";
import { loadView, saveView, viewKey } from "./viewState";

/** What the window can reach: the shell's commands and events. */
export interface Host {
	invoke: Invoke;
	listen(event: string, handler: (payload: unknown) => void): Promise<unknown>;
}

interface FolderInfo {
	root: string;
	name: string;
	/** False when changes made by other programs can't be heard of. */
	watching?: boolean;
}

interface Working {
	folder: DocumentFolder;
	backend: FolderBackend;
	viewKey: string;
}

/** A file that is saved by being deleted and written again is missing for a moment: this long, and it is really gone. */
const GONE_AFTER_MS = 1000;
const KEEP_VIEW_AFTER_MS = 400;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** documentForge's window: the file tree on the left, the main editor in the centre, the secondary editor on the right. */
export async function startApp(host: Host, root: HTMLElement): Promise<void> {
	installInputMode();
	installScrollIndicator();
	const notices = new NoticeCenter();
	const reveal = (path: string): void => void host.invoke("reveal_document", { path }).catch((e: { message?: string }) => notices.notify({ kind: "error", text: `Could not show ${baseName(path)}: ${e?.message ?? String(e)}` }));

	let working: Working | null = null;
	let widths: Widths | null = null;

	// ------------------------------------------------------------------------------- the parts
	const folderName = el("h1", { class: "df-folder-name" });
	const treeNote = el("p", { class: "df-tree-note sf-muted" });
	const treeHost = el("div", { class: "df-tree sf-scroll" });
	const treePanel = el("nav", { class: "df-tree-panel", attrs: { "aria-label": "Folder" } }, el("header", { class: "df-tree-head" }, folderName, button({ iconElement: icon("folder-open"), tooltip: "Open another folder", onClick: () => void chooseFolder("pick_folder") })), treeNote, treeHost);
	const hosts: Record<Slot, HTMLElement> = { main: el("section", { class: "df-panel df-panel--main" }), secondary: el("section", { class: "df-panel df-panel--secondary" }) };

	const drawn = (): Widths => fitWidths(widths ?? defaultWidths(window.innerWidth), window.innerWidth);
	const layOut = (): void => {
		const w = drawn();
		treePanel.style.width = `${w.tree}px`;
		hosts.secondary.style.width = `${w.secondary}px`;
	};
	const setWidth = (side: keyof Widths) => (px: number): void => {
		widths = fitWidths({ ...drawn(), [side]: px }, window.innerWidth);
		layOut();
		keepView();
	};
	const panels = el("div", { class: "df-panels" }, treePanel, divider("Width of the file list", 1, () => drawn().tree, setWidth("tree")), hosts.main, divider("Width of the secondary editor", -1, () => drawn().secondary, setWidth("secondary")), hosts.secondary);
	const startNote = el("p", { class: "sf-muted", text: "Open any folder to work on the markdown documents in it." });
	const start = el("div", { class: "df-start" }, el("h1", { class: "df-start-title", text: "documentForge" }), startNote, button({ label: "Open Folder…", kind: "primary", onClick: () => void chooseFolder("pick_folder") }));
	const noticeHost = el("div");
	mountNotices(noticeHost, notices);
	window.addEventListener("resize", layOut);

	const editors = new EditorPanels(hosts, {
		notices,
		reveal,
		read: (path) => working!.backend.read(path),
		onChange: () => {
			tree.draw();
			keepView();
		},
	});
	const tree = new FileTree(treeHost, {
		open: (slot, path) => void editors.open(slot, path),
		close: (slot) => void editors.close(slot),
		reveal,
		where: (path) => editors.where(path),
		onExpand: () => keepView(),
	});

	// ------------------------------------------------------------- how the window is arranged
	let viewTimer: ReturnType<typeof setTimeout> | undefined;
	let restoring = false;
	const saveViewNow = async (): Promise<void> => {
		clearTimeout(viewTimer);
		viewTimer = undefined;
		if (working) await saveView(host.invoke, working.viewKey, { ...(widths ? { widths } : {}), main: editors.pathIn("main"), secondary: editors.pathIn("secondary"), expanded: tree.expandedFolders() });
	};
	const keepView = (): void => {
		if (restoring || !working) return;
		clearTimeout(viewTimer);
		viewTimer = setTimeout(() => void saveViewNow(), KEEP_VIEW_AFTER_MS);
	};

	// ------------------------------------------------------------------------------ the folder
	/** Saves and closes both documents, remembering what was open. False when text could be neither saved nor kept. */
	const leaveFolder = async (): Promise<boolean> => {
		await saveViewNow();
		restoring = true; // closing the panels is not the author's arrangement
		try {
			return await editors.closeAll();
		} finally {
			restoring = false;
		}
	};

	let choosing = false;
	async function chooseFolder(cmd: "pick_folder" | "pick_recent", args: Record<string, unknown> = {}): Promise<void> {
		if (choosing || closing) return;
		choosing = true;
		try {
			const chosen = (await host.invoke(cmd, args)) as FolderInfo | null;
			if (!chosen) return;
			// The shell keeps the old folder until everything in it is saved and closed, so no save can land in the new one.
			if (!(await leaveFolder())) return;
			await enterFolder((await host.invoke("use_folder")) as FolderInfo);
		} catch (e) {
			if (!working) fill(root, start, noticeHost);
			notices.notify({ kind: "error", key: "folder", sticky: true, text: `The folder could not be opened: ${(e as { message?: string })?.message ?? String(e)}` });
		} finally {
			choosing = false;
		}
	}

	async function enterFolder(info: FolderInfo): Promise<void> {
		const backend = new FolderBackend(host.invoke, {
			onLateWriteRecovery: (path, kept) => notices.notify({ kind: "warning", key: `late:${path}`, sticky: true, text: `Another program changed ${baseName(path)} just as it was saved. What it wrote is kept at ${kept}.`, actions: [{ label: "Reveal", onClick: () => reveal(kept), dismiss: false }] }),
		});
		working = null;
		const folder = await DocumentFolder.open(backend);
		const key = await viewKey(info.root);
		const view = await loadView(host.invoke, key);
		working = { folder, backend, viewKey: key };
		restoring = true;
		try {
			editors.setFolder(folder);
			widths = view.widths ?? null;
			folderName.textContent = info.name;
			folderName.title = info.root;
			drawTree();
			tree.setExpanded(view.expanded ?? []);
			fill(root, panels, noticeHost);
			layOut();
			for (const slot of SLOTS) {
				const path = view[slot];
				// A document that has gone since is not worth a message.
				if (path && folder.entries().some((e) => e.kind === "file" && foldKey(e.path) === foldKey(path))) await editors.open(slot, path, { focus: slot === "main" });
			}
		} finally {
			restoring = false;
		}
		if (info.watching === false) notices.notify({ kind: "warning", key: "watching", sticky: true, text: "documentForge can't hear of changes other programs make in this folder. A save still never overwrites one." });
	}

	function drawTree(): void {
		if (!working) return;
		tree.setEntries(working.folder.entries());
		treeNote.textContent = working.folder.truncated ? "This folder is too big to list in full, so some documents are missing here." : "";
	}

	// ------------------------------------------------------------------- changes made outside
	let batches: Promise<void> = Promise.resolve();
	const onBatch = (batch: { paths: string[]; rescan: boolean }): void => {
		batches = batches.then(() => takeBatch(batch)).catch((e) => console.error("documentForge: a change outside could not be taken in", e));
	};
	async function takeBatch(batch: { paths: string[]; rescan: boolean }): Promise<void> {
		const at = working;
		if (!at) return;
		await at.folder.relist();
		if (at !== working) return;
		drawTree();
		const changed = new Set(batch.paths.map(foldKey));
		for (const slot of SLOTS) {
			const path = editors.pathIn(slot);
			if (!path) continue;
			const listed = at.folder.entries().some((e) => foldKey(e.path) === foldKey(path));
			if (listed && !batch.rescan && !changed.has(foldKey(path))) continue;
			try {
				await at.folder.writer.onDiskChanged(path, await at.backend.read(path));
			} catch (e) {
				if (e instanceof FolderError && e.code === "ENOENT") void checkGone(at, path);
				else console.error("documentForge: a changed document could not be read", e);
			}
		}
	}
	async function checkGone(at: Working, path: string): Promise<void> {
		await wait(GONE_AFTER_MS);
		if (at !== working) return;
		try {
			await at.folder.writer.onDiskChanged(path, await at.backend.read(path));
		} catch (e) {
			if (!(e instanceof FolderError && e.code === "ENOENT") || at !== working) return;
			await at.folder.relist();
			await editors.vanished(path);
			drawTree();
		}
	}

	// -------------------------------------------------------------------------- menu and close
	let closing = false;
	/** Saves everything, then lets the shell quit. While text can be neither saved nor kept it stays open and tries again, until the shell's own limit. */
	async function close(): Promise<void> {
		if (closing) return;
		closing = true;
		while (!(await leaveFolder())) await wait(1000);
		await host.invoke("quit_ready");
	}
	const onMenu = (id: string): void => {
		if (id === "open-folder") void chooseFolder("pick_folder");
		else if (id.startsWith("recent:")) void chooseFolder("pick_recent", { index: Number(id.slice("recent:".length)) });
		else if (id === "undo") editors.undo();
		else if (id === "redo") editors.redo();
		else if (id === "find" || id === "replace") editors.find(id === "replace");
	};
	await Promise.all([
		host.listen("menu", (id) => onMenu(String(id))),
		host.listen("watch-batch", (b) => onBatch(b as { paths: string[]; rescan: boolean })),
		host.listen("close-requested", () => void close()),
	]);

	fill(root, start, noticeHost);
	await chooseFolder("pick_recent", { index: 0 });
	document.documentElement.dataset.ready = "true";
}
