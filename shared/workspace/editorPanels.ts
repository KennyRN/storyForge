import { mountReadOnlyEditor, mountSessionEditor, type MountedEditor, openFind, openFindReplace, redo, undo } from "../editor/editor";
import { button } from "../kit/button";
import { el, fill } from "../kit/dom";
import { noticeIcon } from "../kit/noticeIcons";
import type { NoticeCenter } from "../kit/notices";
import { baseName, foldKey, parentOf } from "../pathRules";
import type { DocumentSession } from "../saving/documentWriter";
import { parseProseFile } from "../saving/proseFile";
import { noticeForOutsideChange, noticesForSave } from "../saving/saveNotices";
import { type DocumentFolder, DocumentRefused } from "../folder/documentFolder";
import type { WorkspaceIcon } from "./workspaceIcon";

export type Slot = "main" | "secondary";
export const SLOTS: readonly Slot[] = ["main", "secondary"];

const NAMES: Record<Slot, string> = { main: "Main editor", secondary: "Secondary editor" };

interface Occupant {
	path: string;
	/** The banner, if any, and the editor. It is moved whole between the panels, so the undo history and the place in the text go with it. */
	body: HTMLElement;
	mounted: MountedEditor;
	/** None for a document that can only be read. */
	session?: DocumentSession<"document">;
}

export interface EditorPanelsHooks {
	notices: NoticeCenter;
	icon: WorkspaceIcon;
	/** The app's name, for the notices. */
	appName: string;
	/** What an empty panel says. */
	empty: Record<Slot, string>;
	/** A document's name as it is shown. Default: its file name. */
	nameOf?(path: string): string;
	/** A document's text, for one that can be read but not edited. */
	read(path: string): Promise<string>;
	reveal(path: string): void;
	/** A panel's document changed. */
	onChange(): void;
}

/**
 * The main and secondary editors. Each holds at most one document, and a document is in at most one of them: an editor isn't told
 * of another's typing, so opening it in the other panel moves it there. Opening, moving and closing run one at a time, and no
 * document leaves a panel until its text is on disk or in a recovery file.
 */
export class EditorPanels {
	private readonly held: Record<Slot, Occupant | null> = { main: null, secondary: null };
	private readonly asked: Record<Slot, number> = { main: 0, secondary: 0 };
	private folder: DocumentFolder | null = null;
	private last: Promise<unknown> = Promise.resolve();
	private active: Slot = "main";
	private endingsShown = new Set<string>();

	constructor(
		private readonly hosts: Record<Slot, HTMLElement>,
		private readonly hooks: EditorPanelsHooks,
	) {
		for (const slot of SLOTS) {
			hosts[slot].setAttribute("aria-label", NAMES[slot]);
			hosts[slot].addEventListener("focusin", () => (this.active = slot));
			this.draw(slot);
		}
	}

	private nameOf(path: string): string {
		return this.hooks.nameOf?.(path) ?? baseName(path);
	}

	private inTurn<T>(task: () => Promise<T>): Promise<T> {
		const run = this.last.then(task, task);
		this.last = run.catch(() => undefined);
		return run;
	}

	/** The folder the documents are in. Close everything first (`closeAll`). */
	setFolder(folder: DocumentFolder | null): void {
		this.folder = folder;
		this.endingsShown.clear();
	}

	pathIn(slot: Slot): string | null {
		return this.held[slot]?.path ?? null;
	}

	where(path: string): Slot | null {
		return SLOTS.find((s) => this.held[s] && foldKey(this.held[s]!.path) === foldKey(path)) ?? null;
	}

	/** Opens a document in a panel, moving it there if the other has it. Of several asked for quickly in one panel, only the last opens. */
	open(slot: Slot, path: string, options: { focus?: boolean } = {}): Promise<void> {
		const ask = ++this.asked[slot];
		return this.inTurn(async () => {
			if (ask !== this.asked[slot] || !this.folder) return;
			const at = this.where(path);
			const opened = at === slot ? true : at ? await this.move(at, slot) : await this.openNew(slot, path, this.folder);
			if (opened && options.focus !== false) this.held[slot]?.mounted.view.focus();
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

	private async openNew(slot: Slot, path: string, folder: DocumentFolder): Promise<boolean> {
		let occupant: Occupant;
		try {
			occupant = await this.mount(path, folder);
		} catch (e) {
			this.hooks.notices.notify({ kind: "error", key: `open:${path}`, text: `Could not open ${this.nameOf(path)}: ${(e as Error)?.message ?? String(e)}`, ms: 8000 });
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

	private async mount(path: string, folder: DocumentFolder): Promise<Occupant> {
		const editor = el("div", { class: "sf-editor" });
		let session: DocumentSession<"document">;
		try {
			session = await folder.writer.open(path);
		} catch (e) {
			if (!(e instanceof DocumentRefused)) throw e;
			// It can't be edited, but it may still be read (a recovery file, say). If not, the reason it can't be edited is the one to give.
			const text = await this.hooks.read(path).catch(() => {
				throw new Error(e.reason);
			});
			const banner = el("div", { class: "sf-editor-banner sf-editor-banner--warning", attrs: { role: "note" } }, noticeIcon("warning", 16), el("span", { text: `Read-only: ${e.reason}` }));
			return { path, body: el("div", { class: "sf-editor-pane" }, banner, editor), mounted: mountReadOnlyEditor(editor, parseProseFile(text).body) };
		}
		this.listen(session);
		return { path: session.path, body: el("div", { class: "sf-editor-pane" }, editor), mounted: mountSessionEditor(editor, session, { spelling: true }), session };
	}

	/** Says so when a save goes wrong or a document changes outside. Both stop when the session closes. */
	private listen(session: DocumentSession<"document">): void {
		const { notices } = this.hooks;
		const ctx = { appName: this.hooks.appName, reveal: this.hooks.reveal };
		session.onSaveResult((result) => {
			const { show, clear } = noticesForSave(result, ctx);
			for (const key of clear) notices.dismissKey(key);
			for (const n of show) {
				if (n.key?.startsWith("endings:")) {
					if (this.endingsShown.has(n.key)) continue;
					this.endingsShown.add(n.key);
				}
				notices.notify(n);
			}
		});
		session.onReload((e) => {
			if (e.cause === "outside-change" && e.recoveryPath) notices.notify(noticeForOutsideChange(session.path, e.recoveryPath, ctx));
		});
	}

	/** Puts a document's unsaved text on disk or in a recovery file. False when neither worked: it must stay open. */
	private async settle(o: Occupant): Promise<boolean> {
		if (!o.session?.dirty) return true;
		const results = (await this.folder?.writer.flushAll()) ?? [];
		return !results.some((r) => r.kind === "recovery-failed" && r.path === o.session!.path);
	}

	private async release(o: Occupant): Promise<void> {
		o.mounted.destroy();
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

	private async closeNow(slots: readonly Slot[]): Promise<boolean> {
		const going = slots.map((s) => this.held[s]).filter((o): o is Occupant => o !== null);
		for (const o of going) if (!(await this.settle(o))) return false;
		for (const s of slots) this.held[s] = null;
		this.changed();
		await Promise.all(going.map((o) => this.release(o)));
		return true;
	}

	/** The open document is gone from the disk: closes it. Unsaved text goes to a recovery file, and the author is told either way. */
	async vanished(path: string): Promise<void> {
		const slot = this.where(path);
		if (!slot) return;
		const unsaved = this.held[slot]?.session?.dirty;
		if ((await this.close(slot)) && !unsaved) this.hooks.notices.notify({ kind: "information", key: `gone:${path}`, text: `${this.nameOf(path)} was moved or deleted outside ${this.hooks.appName}, so it was closed.`, ms: 8000 });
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
		this.hooks.onChange();
	}

	private draw(slot: Slot): void {
		const o = this.held[slot];
		const host = this.hosts[slot];
		if (o && host.contains(o.body)) return; // unchanged: redrawing would lose the scroll position and the focus
		if (!o) {
			fill(host, el("p", { class: "df-empty sf-muted", text: this.hooks.empty[slot] }));
			return;
		}
		fill(
			host,
			el(
				"header",
				{ class: "df-panel-head" },
				el("span", { class: "df-panel-name", text: this.nameOf(o.path) }),
				el("span", { class: "df-panel-folder sf-muted", text: parentOf(o.path) }),
				button({ iconElement: this.hooks.icon("close"), tooltip: "Close", name: `Close ${this.nameOf(o.path)}`, onClick: () => void this.close(slot) }),
			),
			o.body,
		);
	}
}
