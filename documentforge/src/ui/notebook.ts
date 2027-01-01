import { button } from "../../../shared/kit/button";
import { el, fill } from "../../../shared/kit/dom";
import { attachTooltip, hideTooltip } from "../../../shared/kit/tooltip";
import { mountSelectList, type SelectRow, type SelectState } from "../../../shared/kit/selectList";
import type { DocumentFolder } from "../documentFolder";
import type { FolderBackend } from "../folderBackend";
import type { PanelNotebook, Slot } from "./editorPanels";
import { FileTree } from "./fileTree";
import { icon } from "./icons";
import type { NewKind } from "./newEntry";
import type { FavouriteNotebook } from "./favourites";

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
	/** The name the app shows for it: the author's, if it is a favourite and they gave it one. */
	label(book: Notebook): string;
	favourites(): readonly FavouriteNotebook[];
	/** More than one is open and this one isn't pinned, so it may close. */
	canClose(book: Notebook): boolean;
	openFolder(book: Notebook): void;
	openFavourite(book: Notebook, index: number): void;
	/** Makes this one a favourite, or stops it being one. */
	toggleFavourite(book: Notebook): Promise<void>;
	/** It was pinned or unpinned, collapsed or opened out. */
	onArranged(): void;
	close(book: Notebook): void;

	openDocument(slot: Slot, book: Notebook, path: string): void;
	closeDocument(slot: Slot): void;
	swapDocuments(): void;
	reveal(book: Notebook, path: string): void;
	create(book: Notebook, kind: NewKind, path: string): Promise<boolean>;
	where(book: Notebook, path: string): Slot | null;
	onExpand(): void;
}

/** The favourites as rows. Where two have the same name, each says where it is. */
export function favouriteRows(favourites: readonly FavouriteNotebook[]): { key: string; text: string }[] {
	return favourites.map((p, i) => ({ key: `favourite:${i}`, text: favourites.some((q) => q !== p && q.name === p.name) ? `${p.name} (${p.place})` : p.name }));
}

/**
 * An open notebook in the left panel: its name in a box of its own, which opens the list of favourites as storyForge's chapter
 * selector opens its chapters, and below it the notebook's documents. The name stays put; the documents scroll, or are hidden when it is
 * collapsed. Pinned, it stays in the panel: nothing opens in its place, and it can't be closed.
 */
export class Notebook implements PanelNotebook {
	readonly id: number;
	readonly element: HTMLElement;
	readonly tree: FileTree;
	private readonly note = el("p", { class: "df-tree-note sf-muted" });
	private readonly treeHost = el("div", { class: "df-tree" });
	private readonly nameHost = el("div", { class: "df-notebook-name" });
	private readonly fold: HTMLButtonElement;
	private readonly pin: HTMLButtonElement;
	private isPinned = false;
	private isCollapsed = false;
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
		this.fold = el("button", { class: "sf-button sf-button--icon df-notebook-fold", attrs: { type: "button", "aria-label": "Documents" }, on: { click: () => this.foldClicked() } }, icon("chevron"));
		attachTooltip(this.fold, () => (this.isCollapsed ? "Show Documents" : "Hide Documents"));
		// A line while the pointer is on the name, to pin it with; solid, and always there, once it is pinned.
		this.pin = el("button", { class: "sf-button sf-button--icon df-notebook-pin", attrs: { type: "button", "aria-label": "Pin" }, on: { click: () => this.pinClicked() } });
		attachTooltip(this.pin, () => (this.isPinned ? "Unpin" : "Pin"));
		const head = el("div", { class: "df-notebook-head" }, this.fold, this.nameHost, this.pin);
		this.element = el("section", { class: "df-notebook" }, head, this.note, this.treeHost);
		this.tree = new FileTree(this.treeHost, {
			open: (slot, path) => hooks.openDocument(slot, this, path),
			close: (slot) => hooks.closeDocument(slot),
			swap: () => hooks.swapDocuments(),
			reveal: (path) => this.reveal(path),
			create: (kind, path) => hooks.create(this, kind, path),
			where: (path) => hooks.where(this, path),
			onArranged: () => hooks.onExpand(),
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

	get pinned(): boolean {
		return this.isPinned;
	}
	get collapsed(): boolean {
		return this.isCollapsed;
	}
	/** As it was when the app last closed. */
	restore(pinned: boolean, collapsed: boolean): void {
		this.isPinned = pinned;
		this.isCollapsed = collapsed;
		this.drawName();
	}
	/** How far down its list is: taking the element out of the page and putting it back loses it. */
	get scrolled(): number {
		return this.tree.scrollTop;
	}
	set scrolled(top: number) {
		this.tree.scrollTop = top;
	}

	read(path: string): Promise<string> {
		return this.backend.read(path);
	}
	reveal(path: string): void {
		this.hooks.reveal(this, path);
	}

	createPage(path: string): Promise<boolean> {
		return this.hooks.create(this, "file", path);
	}

	/** Draws the name and, if it is open, the list again. */
	drawName(): void {
		const label = this.hooks.label(this);
		this.element.setAttribute("aria-label", label);
		this.treeHost.setAttribute("aria-label", `Documents in ${label}`);
		this.drawFold();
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

	private drawFold(): void {
		this.element.classList.toggle("is-pinned", this.isPinned);
		this.element.classList.toggle("is-collapsed", this.isCollapsed);
		const says = `${this.isCollapsed ? "Show" : "Hide"} the documents in ${this.hooks.label(this)}`;
		this.fold.setAttribute("aria-label", says);
		this.fold.setAttribute("aria-expanded", String(!this.isCollapsed));
		this.pin.setAttribute("aria-label", `${this.isPinned ? "Unpin" : "Pin"} ${this.hooks.label(this)}`);
		fill(this.pin, icon(this.isPinned ? "pinned" : "pin", 16));
	}
	private pinClicked(): void {
		hideTooltip();
		this.isPinned = !this.isPinned;
		this.drawName(); // it can be closed, or no longer can
		this.hooks.onArranged();
		this.pin.focus();
	}
	private foldClicked(): void {
		hideTooltip();
		this.isCollapsed = !this.isCollapsed;
		this.drawFold();
		this.hooks.onArranged();
		this.fold.focus(); // the panel was drawn again round it
	}

	private rows(): SelectRow[] {
		const favourites = this.hooks.favourites();
		return favouriteRows(favourites).map((r, i) => ({ ...r, active: favourites[i].notebook === this.id }));
	}

	/** What can be done with this notebook, as icons under the names. The heart is solid, and undoes it, once it is a favourite. */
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
		const isFavourite = hooks.favourites().some((p) => p.notebook === this.id);
		const heart = action(isFavourite ? "unfavourite" : "favourite", isFavourite ? `Remove ${name} from Favourites` : `Add ${name} to Favourites`, () => {
			hideTooltip();
			// The list stays open, so that the icon is seen to change.
			void hooks.toggleFavourite(this).then(() => this.nameHost.querySelector<HTMLElement>(".df-heart")?.focus());
		});
		heart.classList.add("df-heart");
		heart.classList.toggle("is-active", isFavourite);
		return el(
			"div",
			{ class: "df-notebook-actions" },
			action("folder-open", "Open Notebook", closing(() => hooks.openFolder(this))),
			heart,
			hooks.canClose(this) ? action("close", `Close ${name}`, closing(() => hooks.close(this))) : null,
		);
	}

	private chosen(key: string): void {
		const index = Number(key.slice("favourite:".length));
		if (this.hooks.favourites()[index]?.notebook !== this.id) this.hooks.openFavourite(this, index);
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
