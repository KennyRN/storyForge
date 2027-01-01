import { button } from "../../../shared/kit/button";
import { el } from "../../../shared/kit/dom";
import { hideTooltip } from "../../../shared/kit/tooltip";
import { mountSelectList, type SelectRow, type SelectState } from "../../../shared/kit/selectList";
import type { DocumentFolder } from "../documentFolder";
import type { FolderBackend } from "../folderBackend";
import type { PanelNotebook, Slot } from "./editorPanels";
import { FileTree } from "./fileTree";
import { icon } from "./icons";
import type { NewKind } from "./newEntry";
import type { PinnedNotebook } from "./pinned";

/** What the shell says of a notebook it has opened. */
export interface NotebookInfo {
	notebook: number;
	/** For display, and for remembering how it was arranged. It is never sent back. */
	root: string;
	/** The folder's own name, and where it is, for display. */
	name: string;
	place: string;
	/** False when changes made by other programs can't be heard of. */
	watching?: boolean;
}

export interface NotebookHooks {
	/** The name the app shows for it: the author's, if it is pinned and they gave one. */
	label(book: Notebook): string;
	pinned(): readonly PinnedNotebook[];
	/** More than one is open, so this one may close. */
	canClose(): boolean;
	openFolder(book: Notebook): void;
	openPinned(book: Notebook, index: number): void;
	/** Pins this one, or unpins it. */
	togglePin(book: Notebook): Promise<void>;
	close(book: Notebook): void;

	openDocument(slot: Slot, book: Notebook, path: string): void;
	closeDocument(slot: Slot): void;
	reveal(book: Notebook, path: string): void;
	create(book: Notebook, kind: NewKind, path: string): Promise<boolean>;
	where(book: Notebook, path: string): Slot | null;
	onExpand(): void;
}

/** The pinned notebooks as rows. Where two have the same name, each says where it is. */
export function pinnedRows(pinned: readonly PinnedNotebook[]): { key: string; text: string }[] {
	return pinned.map((p, i) => ({ key: `pinned:${i}`, text: pinned.some((q) => q !== p && q.name === p.name) ? `${p.name} (${p.place})` : p.name }));
}

/**
 * An open notebook in the left panel: its name in a box of its own, which opens the list of pinned notebooks as storyForge's chapter
 * selector opens its chapters, and below it the notebook's documents. The name stays put; the documents scroll.
 */
export class Notebook implements PanelNotebook {
	readonly id: number;
	readonly element: HTMLElement;
	readonly tree: FileTree;
	private readonly note = el("p", { class: "df-tree-note sf-muted" });
	private readonly treeHost = el("div", { class: "df-tree sf-scroll" });
	private readonly nameHost = el("div", { class: "df-notebook-name" });
	private readonly state: SelectState = { expanded: false };
	private readonly select: { render(): void; dispose(): void };

	constructor(
		readonly info: NotebookInfo,
		readonly folder: DocumentFolder,
		readonly backend: FolderBackend,
		readonly viewKey: string,
		private readonly hooks: NotebookHooks,
	) {
		this.id = info.notebook;
		this.element = el("section", { class: "df-notebook" }, this.nameHost, this.note, this.treeHost);
		this.tree = new FileTree(this.treeHost, {
			open: (slot, path) => hooks.openDocument(slot, this, path),
			close: (slot) => hooks.closeDocument(slot),
			reveal: (path) => this.reveal(path),
			create: (kind, path) => hooks.create(this, kind, path),
			where: (path) => hooks.where(this, path),
			onExpand: () => hooks.onExpand(),
		});
		this.select = mountSelectList(
			this.nameHost,
			() => ({ title: hooks.label(this), label: `Notebook: ${hooks.label(this)}`, listLabel: "Notebooks", rows: this.rows(), footer: [this.actions()], onChoose: (key) => this.chosen(key) }),
			this.state,
			{ onToggled: () => this.placeList() },
		);
		this.drawName();
		this.drawDocuments();
	}

	read(path: string): Promise<string> {
		return this.backend.read(path);
	}
	reveal(path: string): void {
		this.hooks.reveal(this, path);
	}

	/** Draws the name and, if it is open, the list again. */
	drawName(): void {
		const label = this.hooks.label(this);
		this.element.setAttribute("aria-label", label);
		this.treeHost.setAttribute("aria-label", `Documents in ${label}`);
		const focused = this.nameHost.contains(document.activeElement);
		this.select.render();
		if (focused && !this.nameHost.contains(document.activeElement)) this.focusName();
		this.placeList();
	}

	drawDocuments(): void {
		this.tree.setEntries(this.folder.entries());
		this.note.textContent = this.folder.truncated ? "This folder is too big to list in full, so some documents are missing here." : "";
	}

	dispose(): void {
		this.select.dispose();
		this.element.remove();
	}

	private focusName(): void {
		this.nameHost.querySelector<HTMLElement>("button")?.focus();
	}

	private rows(): SelectRow[] {
		const pinned = this.hooks.pinned();
		return pinnedRows(pinned).map((r, i) => ({ ...r, active: pinned[i].notebook === this.id }));
	}

	/** What can be done with this notebook, as icons under the names. The pin is the one that takes the pin out while it is pinned. */
	private actions(): HTMLElement {
		const { hooks } = this;
		const name = hooks.label(this);
		const action = (of: Parameters<typeof icon>[0], tooltip: string, onClick: () => void): HTMLElement => {
			const b = button({ iconElement: icon(of, 24), tooltip, onClick });
			b.classList.add("df-hover-icon");
			return b;
		};
		const closing = (act: () => void) => (): void => {
			this.state.expanded = false;
			hideTooltip();
			this.select.render();
			act();
		};
		const isPinned = hooks.pinned().some((p) => p.notebook === this.id);
		const pin = action(isPinned ? "unpin" : "pin", `${isPinned ? "Unpin" : "Pin"} ${name}`, () => {
			hideTooltip();
			// The list stays open, so that the icon is seen to change.
			void hooks.togglePin(this).then(() => this.nameHost.querySelector<HTMLElement>(".df-pin")?.focus());
		});
		pin.classList.add("df-pin");
		return el(
			"div",
			{ class: "df-notebook-actions" },
			action("folder-open", "Open Folder…", closing(() => hooks.openFolder(this))),
			pin,
			hooks.canClose() ? action("close", `Close ${name}`, closing(() => hooks.close(this))) : null,
		);
	}

	private chosen(key: string): void {
		const index = Number(key.slice("pinned:".length));
		if (this.hooks.pinned()[index]?.notebook !== this.id) this.hooks.openPinned(this, index);
	}

	/** The list hangs from the name, fixed to the window so that the panel never cuts it off; with too little room below, it opens upwards. */
	private placeList(): void {
		const list = this.nameHost.querySelector<HTMLElement>(".sf-select-list");
		if (!list) return;
		const r = this.nameHost.getBoundingClientRect();
		const below = window.innerHeight - r.bottom - 14;
		const up = below < Math.min(list.scrollHeight, 200) && r.top > below;
		this.nameHost.classList.toggle("is-up", up);
		Object.assign(list.style, { left: `${r.left}px`, width: `${r.width}px`, maxHeight: `${Math.floor(up ? r.top - 14 : below)}px`, top: up ? "auto" : `${r.bottom}px`, bottom: up ? `${window.innerHeight - r.top}px` : "auto" });
	}
}
