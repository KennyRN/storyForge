import { openFormattingGuide } from "../../../shared/guide/guide";
import "./theme/index.css";
import { isWindows } from "../../../shared/editor/platform";
import { button } from "../../../shared/kit/button";
import { el, fill } from "../../../shared/kit/dom";
import { installInputMode } from "../../../shared/kit/inputMode";
import { mountNotices, NoticeCenter } from "../../../shared/kit/notices";
import { installScrollIndicator } from "../../../shared/kit/scrollIndicator";
import { baseName, foldKey } from "../../../shared/pathRules";
import { DocumentFolder } from "../documentFolder";
import { FolderBackend, FolderError, type Invoke } from "../folderBackend";
import { EditorPanels, SLOTS, type Slot } from "./editorPanels";
import { chevron } from "./chevron";
import { type FavouriteNotebook, openFavouritesDialog } from "./favourites";
import { icon } from "./icons";
import { defaultWidths, divider, fitWidths, NOTEBOOK_MIN, shareHeights, type Widths } from "./layout";
import { favouriteRows, Notebook, type NotebookInfo } from "./notebook";
import { loadView, parseViewState, parseWindowView, saveView, viewKey, WINDOW_VIEW } from "./viewState";

/** What the window can reach: the shell's commands and events. */
export interface Host {
	invoke: Invoke;
	listen(event: string, handler: (payload: unknown) => void): Promise<unknown>;
}

/** A file that is saved by being deleted and written again is missing for a moment: this long, and it is really gone. */
const GONE_AFTER_MS = 1000;
const KEEP_VIEW_AFTER_MS = 400;

/** What the next notebook opened beside the others is, by how many are open. The menu bar says the same (src-tauri/src/lib.rs). */
const ORDINALS = ["Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"];

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

type Batch = { notebook: number; paths: string[]; rescan: boolean };

/** documentForge's window: the open notebooks (folders) on the left, the main editor in the centre, the secondary editor on the right. */
export async function startApp(host: Host, root: HTMLElement): Promise<void> {
	installInputMode();
	installScrollIndicator();
	document.documentElement.dataset.platform = isWindows ? "windows" : "mac";
	const notices = new NoticeCenter();
	const saying = (e: unknown): string => (e as { message?: string })?.message ?? String(e);

	/** The open notebooks, top to bottom, and the height of each as last set; what is drawn is in proportion. */
	let books: Notebook[] = [];
	let heights: number[] = [];
	let favourites: readonly FavouriteNotebook[] = [];
	/** The notebook last used, in the left panel or an editor: Open Notebook replaces it, unless it is pinned. */
	let current: Notebook | null = null;
	const inUse = (): Notebook | null => current ?? books[0] ?? null;
	let widths: Widths | null = null;

	// ------------------------------------------------------------------------------- the parts
	const bookHost = el("div", { class: "df-notebooks" });
	const openAnother = (): string => `Open ${ORDINALS[books.length - 1] ?? "Another"} Notebook`;
	const menuButton = chevron(() => {
		const book = inUse();
		const openNotebook = (instead: Notebook | null) => ({ iconElement: icon("folder-open", 24), onSelect: () => void choose("pick_folder", instead) });
		const another = openAnother();
		return [
			// With several open, it takes the place of the one last used, so it names it.
			{ ...openNotebook(book), label: book && !book.pinned && books.length > 1 ? `Open Notebook in Place of ${label(book)}` : "Open Notebook" },
			favourites.length
				? { label: another, iconElement: icon("folder-plus", 24), submenu: [...favouriteRows(favourites).map((p, i) => ({ label: p.text, disabled: favourites[i].notebook !== null, onSelect: () => void choose("pick_favourite", null, { index: i }) })), { gap: true }, { ...openNotebook(null), label: "Open Notebook" }] }
				: { label: another, iconElement: icon("folder-plus", 24), onSelect: () => void choose("pick_folder", null) },
			{ label: "Favourite Notebooks", iconElement: icon("favourite", 24), onSelect: showFavourites },
		];
	});
	const treePanel = el("nav", { class: "df-tree-panel", attrs: { "aria-label": "Notebooks" } }, menuButton, bookHost);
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
	const panels = el("div", { class: "df-panels" }, treePanel, divider("Width of the notebooks", 1, () => drawn().tree, setWidth("tree")), hosts.main, divider("Width of the secondary editor", -1, () => drawn().secondary, setWidth("secondary")), hosts.secondary);
	const startNote = el("p", { class: "sf-muted", text: "Open any folder to work on the markdown documents in it." });
	const start = el("div", { class: "df-start" }, el("h1", { class: "df-start-title", text: "documentForge" }), startNote, button({ label: "Open Notebook", onClick: () => void choose("pick_folder", null) }));
	// No title bar is drawn: an empty band across the top drags the window, as storyForge's does.
	const band = el("div", { class: "df-titlebar", attrs: { "data-tauri-drag-region": "" } });
	const noticeHost = el("div");
	mountNotices(noticeHost, notices);
	window.addEventListener("resize", layOut);

	const editors = new EditorPanels(hosts, {
		notices,
		onUse: (book) => (current = books.find((b) => b === book) ?? current),
		openWeb: (url) => void host.invoke("open_web_link", { url }).catch((e) => notices.notify({ kind: "error", text: `Could not open ${url}: ${saying(e)}` })),
		onChange: () => {
			for (const b of books) b.tree.draw();
			keepView();
		},
	});

	/** Puts the notebooks in the left panel, with a divider between each and the next. */
	function drawBooks(): void {
		const share = (): void => books.forEach((b, i) => (b.element.style.flexGrow = b.collapsed ? "" : String(heights[i])));
		/** What lies below the `i`th: dragged, it moves the line between the nearest two that show their documents, one above it and one below. */
		const between = (i: number): HTMLElement => {
			const showing = books.filter((b) => !b.collapsed);
			const below = showing.findIndex((b) => books.indexOf(b) > i);
			if (below < 1) return el("div", { class: "df-divider df-divider--across is-still", attrs: { "aria-hidden": "true" } });
			const upper = showing[below - 1];
			return divider(
				upper === books[i] ? `Height of ${label(upper)}` : `Height of ${label(upper)}, from below ${label(books[i])}`,
				1,
				() => upper.element.offsetHeight,
				(px) => {
					const now = showing.map((b) => b.element.offsetHeight);
					const set = shareHeights(now, below - 1, px);
					// The collapsed ones keep their share for when they are opened out.
					const scale = now.reduce((a, b) => a + b, 0) / showing.reduce((a, b) => a + heights[books.indexOf(b)], 0);
					heights = books.map((b, n) => (b.collapsed ? heights[n] * scale : set[showing.indexOf(b)]));
					share();
					keepView();
				},
				true,
			);
		};
		const scrolled = books.map((b) => b.scrolled);
		fill(bookHost, ...books.flatMap((b, i) => (i < books.length - 1 ? [b.element, between(i)] : [b.element])));
		share();
		for (const b of books) b.drawName(); // whether it may close depends on how many there are
		const shown = books.length ? panels : start;
		if (!shown.isConnected) fill(root, band, shown, noticeHost);
		layOut();
		books.forEach((b, i) => (b.scrolled = scrolled[i]));
	}

	// ------------------------------------------------------------- how the window is arranged
	const windowKey = await viewKey(WINDOW_VIEW);
	let viewTimer: ReturnType<typeof setTimeout> | undefined;
	let restoring = false;
	const saveViewNow = async (): Promise<void> => {
		clearTimeout(viewTimer);
		viewTimer = undefined;
		await Promise.all([
			saveView(host.invoke, windowKey, { ...(widths ? { widths } : {}), heights, ...(editors.typewriter ? { typewriter: true } : {}) }),
			...books.map((b) => saveView(host.invoke, b.viewKey, { main: editors.pathIn("main", b), secondary: editors.pathIn("secondary", b), expanded: b.tree.expandedFolders(), kept: b.tree.keptFolders(), home: b.tree.homePaths(), orders: b.tree.homeOrders(), pinned: b.pinned, collapsed: b.collapsed })),
		]);
	};
	const keepView = (): void => {
		if (restoring || !books.length) return;
		clearTimeout(viewTimer);
		viewTimer = setTimeout(() => void saveViewNow(), KEEP_VIEW_AFTER_MS);
	};
	/** Remembers how things are, then closes documents: that isn't the author's arrangement, so it isn't remembered. */
	const putAway = async (close: () => Promise<boolean>): Promise<boolean> => {
		await saveViewNow();
		restoring = true;
		try {
			return await close();
		} finally {
			restoring = false;
		}
	};

	// --------------------------------------------------------------------------- the notebooks
	const favouriteOf = (b: Notebook): FavouriteNotebook | undefined => favourites.find((p) => p.notebook === b.id);
	const label = (b: Notebook): string => favouriteOf(b)?.name ?? b.info.name;

	let choosing = false;
	/** One change of notebooks at a time, and none once the app is closing. */
	async function change(task: () => Promise<void>, failed: string): Promise<void> {
		if (choosing || closing) return;
		choosing = true;
		try {
			await task();
		} catch (e) {
			notices.notify({ kind: "error", key: "folder", sticky: true, text: `${failed}: ${saying(e)}` });
		} finally {
			choosing = false;
		}
	}

	/** Opens a folder in place of a notebook, or below the others. A pinned one keeps its place, so it opens below. */
	const choose = (cmd: "pick_folder" | "pick_recent" | "pick_favourite", inPlaceOf: Notebook | null, args: Record<string, unknown> = {}): Promise<void> =>
		change(async () => {
			const instead = inPlaceOf?.pinned ? null : inPlaceOf;
			const replace = instead?.id ?? null;
			const chosen = await host.invoke(cmd, { ...args, replace });
			if (!chosen) return;
			// The shell keeps the old folder until everything in it is saved and closed.
			if (instead && !(await putAway(() => editors.closeNotebook(instead)))) return;
			const info = (await host.invoke("use_folder", { replace }).catch((e) => {
				if (instead) editors.keepNotebook(instead);
				throw e;
			})) as NotebookInfo;
			try {
				current = await enter(info, instead, instead !== null || books.length === 0);
			} catch (e) {
				await forget(info.notebook, instead);
				throw e;
			}
		}, "The folder could not be opened");

	/** A folder that opened but can't be listed: it goes, and so does the notebook it was to replace, which is closed by now. */
	async function forget(id: number, instead: Notebook | null): Promise<void> {
		await host.invoke("close_folder", { notebook: id });
		if (instead) remove(instead);
		await refreshFavourites();
	}

	function remove(book: Notebook): void {
		const i = books.indexOf(book);
		if (i < 0) return;
		books.splice(i, 1);
		heights.splice(i, 1);
		if (current === book) current = null;
		book.dispose();
		drawBooks();
	}

	const canClose = (book: Notebook): boolean => books.length > 1 && !book.pinned;
	const closeBook = (book: Notebook): Promise<void> =>
		change(async () => {
			if (!canClose(book) || !(await putAway(() => editors.closeNotebook(book)))) return;
			await host.invoke("close_folder", { notebook: book.id }); // it has no way to fail but the shell being gone
			remove(book);
			await refreshFavourites();
			await saveViewNow();
		}, "The notebook could not be closed");

	/** Draws a notebook the shell has opened. `documents`: its documents open again too, in the panels that are
	 * empty. `asLeft`: it is pinned or collapsed again if it was. */
	async function enter(info: NotebookInfo, instead: Notebook | null, documents: boolean, asLeft = false): Promise<Notebook> {
		const invoke: Invoke = (cmd, args) => host.invoke(cmd, { notebook: info.notebook, ...args });
		const backend = new FolderBackend(invoke, {
			onLateWriteRecovery: (path, kept) => notices.notify({ kind: "warning", key: `${info.notebook}:late:${path}`, sticky: true, text: `Another program changed ${baseName(path)} just as it was saved. What it wrote is kept at ${kept}.`, actions: [{ label: "Reveal", onClick: () => book.reveal(kept), dismiss: false }] }),
		});
		const folder = await DocumentFolder.open(backend);
		const key = await viewKey(info.root);
		const view = await loadView(host.invoke, key, parseViewState);
		const book = new Notebook(info, folder, backend, key, {
			label,
			favourites: () => favourites,
			canClose,
			onArranged: () => {
				drawBooks();
				keepView();
			},
			openFolder: (b) => void choose("pick_folder", b),
			toggleFavourite: (b) => toggleFavourite(b),
			openFavourite: (b, index) => void choose("pick_favourite", b, { index }),
			close: (b) => void closeBook(b),
			openDocument: (slot, b, path) => void editors.open(slot, b, path),
			closeDocument: (slot) => void editors.close(slot),
			swapDocuments: () => void editors.swap(),
			reveal: (b, path) => void host.invoke("reveal_document", { notebook: b.id, path }).catch((e) => notices.notify({ kind: "error", text: `Could not show ${baseName(path)}: ${saying(e)}` })),
			create: async (b, kind, path) => {
				try {
					await b.folder.create(kind, path);
					b.drawDocuments();
					return true;
				} catch (e) {
					const taken = (e as { code?: string })?.code === "EEXIST";
					notices.notify({ kind: "error", text: `Could not make ${baseName(path).replace(/\.md$/i, "")}: ${taken ? "something with that name is there already" : saying(e)}` });
					return false;
				}
			},
			where: (b, path) => editors.where(b, path),
			onExpand: () => keepView(),
		});
		for (const type of ["focusin", "pointerdown"]) book.element.addEventListener(type, () => (current = book));
		restoring = true;
		try {
			const at = instead ? books.indexOf(instead) : -1;
			if (at >= 0) {
				books[at] = book;
				instead!.dispose();
			} else {
				// A new one takes an equal part of the panel.
				heights.push(heights.length ? heights.reduce((a, b) => a + b, 0) / heights.length : NOTEBOOK_MIN);
				books.push(book);
			}
			if (asLeft) book.restore(view.pinned === true, view.collapsed === true);
			book.tree.setKept(view.kept ?? []);
			book.tree.setHome(view.home ?? [], view.orders ?? {});
			book.tree.setExpanded(view.expanded ?? []);
			await refreshFavourites();
			drawBooks();
			for (const slot of documents ? SLOTS : []) {
				const path = view[slot];
				// A document that has gone since is not worth a message.
				if (path && editors.isEmpty(slot) && folder.entries().some((e) => e.kind === "file" && foldKey(e.path) === foldKey(path))) await editors.open(slot, book, path, { focus: slot === "main" });
			}
		} finally {
			restoring = false;
		}
		keepView();
		if (info.watching === false) notices.notify({ kind: "warning", key: "watching", sticky: true, text: `documentForge can't hear of changes other programs make in ${label(book)}. A save still never overwrites one.` });
		return book;
	}

	// --------------------------------------------------------------------- the favourites
	function setFavourites(list: unknown): void {
		if (!Array.isArray(list)) return;
		favourites = list as FavouriteNotebook[];
		for (const b of books) b.drawName();
	}
	const refreshFavourites = async (): Promise<void> => setFavourites(await host.invoke("favourite_list"));
	/** Every change answers with the new list; a cancelled picker with nothing. */
	async function changeFavourites(cmd: "favourite_notebook" | "favourite_folder" | "unfavourite_notebook" | "rename_favourite", args: Record<string, unknown> = {}): Promise<void> {
		try {
			setFavourites(await host.invoke(cmd, args));
		} catch (e) {
			notices.notify({ kind: "error", key: "favourites", text: `The favourites could not be changed: ${saying(e)}` });
		}
	}
	function toggleFavourite(book: Notebook): Promise<void> {
		const entry = favouriteOf(book);
		return entry ? changeFavourites("unfavourite_notebook", { index: favourites.indexOf(entry) }) : changeFavourites("favourite_notebook", { notebook: book.id });
	}
	function showFavourites(): void {
		openFavouritesDialog({
			list: () => favourites,
			others: () => books.filter((b) => !favouriteOf(b)).map((b) => ({ name: b.info.name, place: b.info.place, add: () => toggleFavourite(b) })),
			rename: (index, name) => changeFavourites("rename_favourite", { index, name }),
			remove: (index) => changeFavourites("unfavourite_notebook", { index }),
			open: (index, another) => void choose("pick_favourite", another ? null : inUse(), { index }),
			another: openAnother,
			add: () => changeFavourites("favourite_folder"),
		});
	}

	// ------------------------------------------------------------------- changes made outside
	let batches: Promise<void> = Promise.resolve();
	const onBatch = (batch: Batch): void => {
		batches = batches.then(() => takeBatch(batch)).catch((e) => console.error("documentForge: a change outside could not be taken in", e));
	};
	async function takeBatch(batch: Batch): Promise<void> {
		const at = books.find((b) => b.id === batch.notebook);
		if (!at) return;
		await at.folder.relist();
		if (!books.includes(at)) return;
		at.drawDocuments();
		const changed = new Set(batch.paths.map(foldKey));
		for (const slot of SLOTS) {
			const path = editors.pathIn(slot, at);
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
	async function checkGone(at: Notebook, path: string): Promise<void> {
		await wait(GONE_AFTER_MS);
		if (!books.includes(at)) return;
		try {
			await at.folder.writer.onDiskChanged(path, await at.backend.read(path));
		} catch (e) {
			if (!(e instanceof FolderError && e.code === "ENOENT") || !books.includes(at)) return;
			await at.folder.relist();
			await editors.vanished(at, path);
			at.drawDocuments();
		}
	}

	// -------------------------------------------------------------------------- menu and close
	let closing = false;
	/** Saves everything, then lets the shell quit. While text can be neither saved nor kept it stays open and tries again, until the shell's own limit. */
	async function close(): Promise<void> {
		if (closing) return;
		closing = true;
		while (!(await putAway(() => editors.closeAll()))) await wait(1000);
		await host.invoke("quit_ready");
	}
	const onMenu = (id: string): void => {
		const instead = inUse();
		if (id === "open-folder") void choose("pick_folder", instead);
		else if (id === "open-another") void choose("pick_folder", null);
		else if (id.startsWith("recent:")) void choose("pick_recent", instead, { index: Number(id.slice("recent:".length)) });
		else if (id === "formatting-guide") openFormattingGuide();
		else if (id === "undo") editors.undo();
		else if (id === "redo") editors.redo();
		else if (id === "find" || id === "replace") editors.find(id === "replace");
	};
	await Promise.all([
		host.listen("menu", (id) => onMenu(String(id))),
		host.listen("watch-batch", (b) => onBatch(b as Batch)),
		host.listen("close-requested", () => void close()),
	]);

	// The notebooks that were open last, as they were.
	drawBooks();
	await change(async () => {
		const view = await loadView(host.invoke, windowKey, parseWindowView);
		widths = view.widths ?? null;
		editors.setTypewriter(view.typewriter === true);
		const { opened, failed } = (await host.invoke("reopen_folders")) as { opened: NotebookInfo[]; failed: string[] };
		for (const info of opened) {
			try {
				await enter(info, null, true, true);
			} catch {
				await forget(info.notebook, null);
				failed.push(info.name);
			}
		}
		if (view.heights?.length === books.length) heights = view.heights;
		drawBooks();
		if (failed.length) notices.notify({ kind: "warning", key: "reopen", sticky: true, text: `${failed.join(" and ")} could not be opened. Is the folder still there, and its disk connected?` });
	}, "The notebooks could not be opened");
	document.documentElement.dataset.ready = "true";
}
