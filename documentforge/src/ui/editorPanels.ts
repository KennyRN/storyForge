import { contextMenu, type TextMenuHooks } from "../../../shared/editor/contextMenu";
import { mountReadOnlyEditor, mountSessionEditor, type MountedEditor, openFind, openFindReplace, redo, undo } from "../../../shared/editor/editor";
import { editorLinks } from "../../../shared/editor/links";
import { DEFAULT_SPECIAL_CHARACTERS } from "../../../shared/editor/typing/defaults";
import { el, fill } from "../../../shared/kit/dom";
import { noticeIcon } from "../../../shared/kit/noticeIcons";
import type { NoticeCenter } from "../../../shared/kit/notices";
import { baseName, foldKey } from "../../../shared/pathRules";
import type { DocumentSession } from "../../../shared/saving/documentWriter";
import { parseProseFile } from "../../../shared/saving/proseFile";
import { noticeForOutsideChange, noticesForSave } from "../../../shared/saving/saveNotices";
import { documentLinks } from "./documentLinks";
import { pageMenu } from "./pageMenu";
import { type DocumentFolder, DocumentRefused } from "../documentFolder";

export type Slot = "main" | "secondary";
export const SLOTS: readonly Slot[] = ["main", "secondary"];

const NAMES: Record<Slot, string> = { main: "Main editor", secondary: "Secondary editor" };

/** An open notebook, as far as its documents go. */
export interface PanelNotebook {
	readonly id: number;
	readonly folder: DocumentFolder;
	/** A document's text, for one that can be read but not edited. */
	read(path: string): Promise<string>;
	reveal(path: string): void;
	/** Makes an empty page and lists it; false when it could not, and the author has been told. */
	createPage(path: string): Promise<boolean>;
}

interface Occupant {
	book: PanelNotebook;
	path: string;
	/** The banner, if any, and the editor. It is moved whole between the panels, so the undo history and the place in the text go with it. */
	body: HTMLElement;
	mounted: MountedEditor;
	/** Lets its pictures go. */
	release(): void;
	/** None for a document that can only be read. */
	session?: DocumentSession<"document">;
}

export interface EditorPanelsHooks {
	notices: NoticeCenter;
	/** The author is in one of this notebook's documents. */
	onUse(book: PanelNotebook): void;
	/** A web page or an email address, from a link. */
	openWeb(url: string): void;
	/** A panel's document changed. */
	onChange(): void;
}

/**
 * The main and secondary editors, over every open notebook. Each holds at most one document, and a document is in at most one of them: an editor isn't told
 * of another's typing, so opening it in the other panel moves it there. Opening, moving and closing run one at a time, and no
 * document leaves a panel until its text is on disk or in a recovery file.
 */
export class EditorPanels {
	private readonly held: Record<Slot, Occupant | null> = { main: null, secondary: null };
	private readonly asked: Record<Slot, number> = { main: 0, secondary: 0 };
	private last: Promise<unknown> = Promise.resolve();
	private active: Slot = "main";
	private endingsShown = new Set<string>();
	private readonly gone = new WeakSet<PanelNotebook>();
	private typewriterOn = false;

	constructor(
		private readonly hosts: Record<Slot, HTMLElement>,
		private readonly hooks: EditorPanelsHooks,
	) {
		for (const slot of SLOTS) {
			hosts[slot].addEventListener("focusin", () => {
				this.active = slot;
				const o = this.held[slot];
				if (o) hooks.onUse(o.book);
			});
			this.draw(slot);
		}
	}

	private inTurn<T>(task: () => Promise<T>): Promise<T> {
		const run = this.last.then(task, task);
		this.last = run.catch(() => undefined);
		return run;
	}

	/** The panel's document, if it is this notebook's. */
	pathIn(slot: Slot, book: PanelNotebook): string | null {
		const o = this.held[slot];
		return o?.book === book ? o.path : null;
	}

	isEmpty(slot: Slot): boolean {
		return this.held[slot] === null;
	}

	where(book: PanelNotebook, path: string): Slot | null {
		return SLOTS.find((s) => this.held[s]?.book === book && foldKey(this.held[s]!.path) === foldKey(path)) ?? null;
	}

	/** Opens a document in a panel, moving it there if the other has it. Of several asked for quickly in one panel, only the last opens. */
	open(slot: Slot, book: PanelNotebook, path: string, options: { focus?: boolean } = {}): Promise<void> {
		const ask = ++this.asked[slot];
		return this.inTurn(async () => {
			if (ask !== this.asked[slot] || this.gone.has(book)) return;
			const at = this.where(book, path);
			const opened = at === slot ? true : at ? await this.move(at, slot) : await this.openNew(slot, book, path);
			if (opened && options.focus !== false) this.held[slot]?.mounted.view.focus();
		});
	}

	/** The two panels' documents change places. With one empty, the other's document goes there. Neither leaves the window, so nothing needs saving first. */
	swap(): Promise<void> {
		return this.inTurn(async () => {
			const { main, secondary } = this.held;
			if (!main && !secondary) return;
			const was = [main, secondary].flatMap((o) => (o ? [{ view: o.mounted.view, top: o.mounted.view.scrollDOM.scrollTop, focused: o.mounted.view.hasFocus }] : []));
			this.held.main = secondary;
			this.held.secondary = main;
			this.changed();
			for (const w of was) {
				w.view.scrollDOM.scrollTop = w.top;
				if (w.focused) w.view.focus();
			}
		});
	}

	private async move(from: Slot, to: Slot): Promise<boolean> {
		const displaced = this.held[to];
		if (displaced && !(await this.settle(displaced))) return false;
		const scroller = this.held[from]!.mounted.view.scrollDOM;
		const top = scroller.scrollTop;
		this.held[to] = this.held[from];
		this.held[from] = null;
		this.changed();
		scroller.scrollTop = top;
		if (displaced) await this.release(displaced);
		return true;
	}

	private async openNew(slot: Slot, book: PanelNotebook, path: string): Promise<boolean> {
		let occupant: Occupant;
		try {
			occupant = await this.mount(book, path);
		} catch (e) {
			this.hooks.notices.notify({ kind: "error", key: `${book.id}:open:${path}`, text: `Could not open ${baseName(path)}: ${(e as Error)?.message ?? String(e)}`, ms: 8000 });
			return false;
		}
		const displaced = this.held[slot];
		if (displaced && !(await this.settle(displaced))) {
			await this.release(occupant);
			return false;
		}
		this.held[slot] = occupant;
		this.changed();
		if (displaced) await this.release(displaced);
		return true;
	}

	private async mount(book: PanelNotebook, path: string): Promise<Occupant> {
		const editor = el("div", { class: "sf-editor" });
		// Beside the document the words are in, so neither takes the other's place.
		const beside = (at: string, options?: { focus: boolean }): void => void this.open(this.where(book, at) ?? (this.where(book, path) === "secondary" ? "main" : "secondary"), book, at, options);
		const links = documentLinks({
			fromFile: path,
			documents: () => book.folder.entries(),
			readImage: (at) => book.folder.readImage(at),
			openDocument: (at) => beside(at),
			openWeb: (url) => this.hooks.openWeb(url),
		});
		const release = (): void => links.images.release();
		let session: DocumentSession<"document">;
		try {
			session = await book.folder.writer.open(path);
		} catch (e) {
			if (!(e instanceof DocumentRefused)) throw e;
			// It can't be edited, but it may still be read (a recovery file, say). If not, the reason it can't be edited is the one to give.
			const text = await book.read(path).catch(() => {
				throw new Error(e.reason);
			});
			const banner = el("div", { class: "sf-editor-banner sf-editor-banner--warning", attrs: { role: "note" } }, noticeIcon("warning", 16), el("span", { text: `Read-only: ${e.reason}` }));
			return { book, path, body: el("div", { class: "sf-editor-pane" }, banner, editor), mounted: mountReadOnlyEditor(editor, parseProseFile(text).body, { extras: [editorLinks(links, null)] }), release };
		}
		this.listen(book, session);
		const occupant: Occupant = { book, path: session.path, body: el("div", { class: "sf-editor-pane" }, editor), mounted: mountSessionEditor(editor, session, { links, spelling: false, typewriter: null, extras: [contextMenu(this.textMenu(() => occupant, pageMenu({ fromFile: path, entries: () => book.folder.entries(), create: (at) => book.createPage(at), openBeside: (at) => beside(at, { focus: false }), links })))] }), release, session };
		return occupant;
	}

	/** storyForge's right-click menu, with pages where that has the Codex, and no chapters. As there, only the main editor has typewriter scrolling. */
	private textMenu(of: () => Occupant, own: TextMenuHooks["own"]): TextMenuHooks {
		return {
			own,
			active: () => true,
			typewriter: () => (this.held.main === of() ? { available: true, on: this.typewriterOn } : null),
			toggleTypewriter: () => {
				this.setTypewriter(!this.typewriterOn);
				this.hooks.onChange();
			},
			find: () => openFind(of().mounted.view),
			specialCharacters: () => DEFAULT_SPECIAL_CHARACTERS,
		};
	}

	/** Typewriter scrolling in the main editor. */
	get typewriter(): boolean {
		return this.typewriterOn;
	}
	setTypewriter(on: boolean): void {
		this.typewriterOn = on;
		for (const slot of SLOTS) this.held[slot]?.mounted.setTypewriter?.(on && slot === "main" ? "middle" : null);
	}

	/** Says so when a save goes wrong or a document changes outside. Both stop when the session closes. */
	private listen(book: PanelNotebook, session: DocumentSession<"document">): void {
		const { notices } = this.hooks;
		const ctx = { appName: "documentForge", reveal: (path: string) => book.reveal(path) };
		const own = (key: string): string => `${book.id}:${key}`; // two notebooks may each have a README.md
		session.onSaveResult((result) => {
			const { show, clear } = noticesForSave(result, ctx);
			for (const key of clear) notices.dismissKey(own(key));
			for (const n of show) {
				if (n.key?.startsWith("endings:")) {
					if (this.endingsShown.has(own(n.key))) continue;
					this.endingsShown.add(own(n.key));
				}
				notices.notify(n.key ? { ...n, key: own(n.key) } : n);
			}
		});
		session.onReload((e) => {
			if (e.cause !== "outside-change" || !e.recoveryPath) return;
			const n = noticeForOutsideChange(session.path, e.recoveryPath, ctx);
			notices.notify(n.key ? { ...n, key: own(n.key) } : n);
		});
	}

	/** Puts a document's unsaved text on disk or in a recovery file. False when neither worked: it must stay open. */
	private async settle(o: Occupant): Promise<boolean> {
		if (!o.session?.dirty) return true;
		const results = await o.book.folder.writer.flushAll();
		return !results.some((r) => r.kind === "recovery-failed" && r.path === o.session!.path);
	}

	private async release(o: Occupant): Promise<void> {
		o.mounted.destroy();
		o.release();
		await o.session?.close();
	}

	/** Closes a panel's document. False when its text could be neither saved nor kept, so it stays open. */
	close(slot: Slot): Promise<boolean> {
		this.asked[slot]++;
		return this.inTurn(() => this.closeNow([slot]));
	}

	/** Closes both, or neither if either's text could be neither saved nor kept. */
	closeAll(): Promise<boolean> {
		for (const slot of SLOTS) this.asked[slot]++;
		return this.inTurn(() => this.closeNow(SLOTS));
	}

	/** Closes the notebook's documents, as `closeAll` does, and opens no more of them. False leaves the notebook as it was. */
	closeNotebook(book: PanelNotebook): Promise<boolean> {
		return this.inTurn(async () => {
			if (!(await this.closeNow(SLOTS.filter((s) => this.held[s]?.book === book)))) return false;
			this.gone.add(book);
			return true;
		});
	}

	private async closeNow(slots: readonly Slot[]): Promise<boolean> {
		const going = slots.map((s) => this.held[s]).filter((o): o is Occupant => o !== null);
		for (const o of going) if (!(await this.settle(o))) return false;
		for (const s of slots) this.held[s] = null;
		this.changed();
		await Promise.all(going.map((o) => this.release(o)));
		return true;
	}

	/** The notebook stays open after all. */
	keepNotebook(book: PanelNotebook): void {
		this.gone.delete(book);
	}

	/** The open document is gone from the disk: closes it. Unsaved text goes to a recovery file, and the author is told either way. */
	async vanished(book: PanelNotebook, path: string): Promise<void> {
		const slot = this.where(book, path);
		if (!slot) return;
		const unsaved = this.held[slot]?.session?.dirty;
		if ((await this.close(slot)) && !unsaved) this.hooks.notices.notify({ kind: "information", key: `${book.id}:gone:${path}`, text: `${baseName(path)} was moved or deleted outside documentForge, so it was closed.`, ms: 8000 });
	}

	undo(): void {
		this.withActive(undo);
	}
	redo(): void {
		this.withActive(redo);
	}
	find(replace = false): void {
		this.withActive(replace ? openFindReplace : openFind);
	}

	/** The editor last used, else whichever is open. */
	private withActive(act: (view: MountedEditor["view"]) => unknown): void {
		const o = this.held[this.active] ?? this.held.main ?? this.held.secondary;
		if (o) act(o.mounted.view);
	}

	private changed(): void {
		for (const slot of SLOTS) this.draw(slot);
		this.setTypewriter(this.typewriterOn); // a document may have moved to the other panel
		this.hooks.onChange();
	}

	private draw(slot: Slot): void {
		const o = this.held[slot];
		const host = this.hosts[slot];
		if (o && host.contains(o.body)) return; // unchanged: redrawing would lose the scroll position and the focus
		// No name is drawn over a document: the list shows which is open where. A screen reader hears it from the panel.
		host.setAttribute("aria-label", o ? `${NAMES[slot]}: ${baseName(o.path)}` : NAMES[slot]);
		if (!o) {
			// The main panel is always there. The secondary one is blank until it is used, as storyForge's Codex entry panel is.
			fill(host, ...(slot === "main" ? [el("div", { class: "df-card" }, el("p", { class: "df-empty sf-muted", text: "Choose a document from the list." }))] : []));
			return;
		}
		fill(host, el("div", { class: "df-card" }, o.body));
	}
}
