import { foldKey, parentOf } from "../../../shared/pathRules";
import { primaryModifier, isWindows } from "../../../shared/editor/platform";
import { button } from "../../../shared/kit/button";
import { el, fill } from "../../../shared/kit/dom";
import { menuPoint, showMenu, type MenuItem } from "../../../shared/kit/menu";
import type { FolderEntry } from "../folderBackend";
import { homeRows, ordersNow, putAtHome, takeFromHome } from "./homeZone";
import { icon } from "./icons";
import type { Slot } from "./editorPanels";
import { newEntryRow, newNameProblem, newPath, type NewKind } from "./newEntry";
import { installRowDrag } from "./rowDrag";
import { foldersAbove, type TreeRow } from "./treeRows";

export interface FileTreeHooks {
	open(slot: Slot, path: string): void;
	/** Closes the panel's document. */
	close(slot: Slot): void;
	/** The two panels' documents change places. */
	swap(): void;
	reveal(path: string): void;
	/** Makes an empty page or a folder; false when it could not, and the author has been told. */
	create(kind: NewKind, path: string): Promise<boolean>;
	/** Which panel holds the document, if any. */
	where(path: string): Slot | null;
	/** A folder was opened or closed, or what is at home changed. */
	onArranged(): void;
}

/**
 * The document file tree. A click opens a document in the main editor, or closes the one in the secondary editor; the menu (right-click, or the menu key), the button on the
 * row and ⌘-click (Ctrl-click on Windows) open it in the secondary editor. Arrow keys move, as in any tree. Above the list is the home zone:
 * what is dragged there stays there, in the author's order, while the list scrolls below it from A to Z.
 */
export class FileTree {
	private entries: readonly FolderEntry[] = [];
	private expanded = new Set<string>();
	/** Folders made here: they show while they are empty, where others with no document are left out. */
	private kept = new Set<string>();
	/** A new page or folder being named. */
	private draft: { parent: string; row: ReturnType<typeof newEntryRow> } | null = null;
	/** What is at home, in order, and how many of `rows` are drawn there. */
	private home: string[] = [];
	private atHome = 0;
	/** The order of what is in each folder at home. */
	private orders = new Map<string, string[]>();
	private ordered = false;
	private readonly homeHost = el("div", { class: "df-home sf-scroll", attrs: { role: "group", "aria-label": "Home" } });
	private readonly list = el("div", { class: "df-list sf-scroll", attrs: { role: "group", "aria-label": "A to Z" } });
	private rows: TreeRow[] = [];
	private nodes: HTMLElement[] = [];
	/** What is drawn now, so a change that shows nothing new leaves the rows (and a tooltip or a press on one) alone. */
	private drawn = "";
	/** The row the keyboard is on. */
	private current: string | null = null;

	constructor(
		private readonly host: HTMLElement,
		private readonly hooks: FileTreeHooks,
	) {
		host.setAttribute("role", "tree");
		host.append(this.homeHost, this.list);
		installRowDrag(host, this.homeHost, this.list, {
			about: (path) => {
				const r = this.rows[this.indexOf(path)];
				return r ? { name: r.name, atHome: this.isHome(path) } : null;
			},
			homeTops: () => this.rows.slice(0, this.atHome).flatMap((r, i) => (r.depth === 0 ? [{ path: r.path, node: this.nodes[i] }] : [])),
			beside: (path) => {
				const at = this.indexOf(path);
				if (at < 0 || at >= this.atHome || this.rows[at].depth === 0) return [];
				const parent = foldKey(parentOf(path));
				return this.rows.slice(0, this.atHome).flatMap((r, i) => (r.depth > 0 && foldKey(parentOf(r.path)) === parent ? [{ path: r.path, node: this.nodes[i] }] : []));
			},
			reorder: (path, before) => {
				const parent = foldKey(parentOf(path));
				this.orders.set(parent, putAtHome(this.orders.get(parent) ?? [], path, before));
				this.draw();
				this.hooks.onArranged();
			},
			toHome: (path, before) => this.arrange(putAtHome(this.home, path, before)),
			fromHome: (path) => this.arrange(takeFromHome(this.home, path)),
		});
		host.addEventListener("keydown", (e) => this.onKey(e));
		// Below the last document: what is made goes at the top.
		host.addEventListener("contextmenu", (e) => {
			if (e.target instanceof Element && e.target.closest(".df-row")) return;
			e.preventDefault();
			this.hostMenu(e);
		});
	}

	setEntries(entries: readonly FolderEntry[]): void {
		this.entries = entries;
		this.draw();
		if (this.ordered) this.hooks.onArranged(); // something new has its place
		this.ordered = false;
	}

	expandedFolders(): string[] {
		return [...this.expanded];
	}

	setExpanded(folders: readonly string[]): void {
		this.expanded = new Set(folders.map(foldKey));
		this.draw();
	}

	homePaths(): string[] {
		return [...this.home];
	}

	homeOrders(): Record<string, string[]> {
		return Object.fromEntries(this.orders);
	}

	setHome(paths: readonly string[], orders?: Readonly<Record<string, string[]>>): void {
		this.home = [...paths];
		if (orders) this.orders = new Map(Object.entries(orders));
		this.draw();
	}

	private isHome(path: string): boolean {
		return this.home.some((h) => foldKey(h) === foldKey(path));
	}

	private arrange(home: string[]): void {
		this.setHome(home);
		this.hooks.onArranged();
	}

	get scrollTop(): number {
		return this.list.scrollTop;
	}
	set scrollTop(top: number) {
		this.list.scrollTop = top;
	}

	keptFolders(): string[] {
		return [...this.kept];
	}

	setKept(folders: readonly string[]): void {
		this.kept = new Set(folders.map(foldKey));
		this.draw();
	}

	/** Opens the folders above a document, so its row shows. */
	show(path: string): void {
		const before = this.expanded.size;
		for (const f of foldersAbove(path)) this.expanded.add(foldKey(f));
		this.draw();
		if (this.expanded.size !== before) this.hooks.onArranged();
		this.nodes[this.indexOf(path)]?.scrollIntoView({ block: "nearest" });
	}

	private indexOf(path: string | null): number {
		return path === null ? -1 : this.rows.findIndex((r) => foldKey(r.path) === foldKey(path));
	}

	draw(): void {
		const orders = ordersNow(this.entries, this.home, this.orders);
		if (orders) [this.orders, this.ordered] = [orders, true];
		const { home, rest } = homeRows(this.entries, this.home, this.expanded, this.kept, this.orders);
		const rows = [...home, ...rest];
		// The folder a name was being typed in has gone: so has the box.
		if (this.draft?.parent && !rows.some((r) => r.open && foldKey(r.path) === foldKey(this.draft!.parent))) this.draft = null;
		const drawn = (this.draft ? `${this.draft.parent}/` : "") + JSON.stringify([home.length, rows.map((r) => [r, r.kind === "file" && this.hooks.where(r.path)])]);
		if (drawn === this.drawn) return;
		this.drawn = drawn;
		const hadFocus = this.host.contains(document.activeElement) && document.activeElement !== this.draft?.row.input; // the box looks after its own
		const tops = [this.homeHost.scrollTop, this.list.scrollTop];
		this.rows = rows;
		this.atHome = home.length;
		if (this.indexOf(this.current) < 0) this.current = this.rows[0]?.path ?? null;
		this.nodes = this.rows.map((r) => this.row(r));
		const show = (): void => {
			const nested = this.nested();
			fill(this.homeHost, ...(nested.home.length ? nested.home : [el("div", { class: "df-home-empty" }, icon("home"))]));
			fill(this.list, ...nested.rest, this.rows.length === 0 && !this.draft ? el("p", { class: "df-tree-empty sf-muted", text: "There are no markdown documents in this folder." }) : null);
			this.host.classList.toggle("has-home", nested.home.length > 0);
			this.host.classList.toggle("is-all-home", nested.home.length > 0 && nested.rest.length === 0);
		};
		this.draft ? this.draft.row.redraw(show) : show();
		this.rows.length ? this.host.removeAttribute("tabindex") : (this.host.tabIndex = 0); // with no row to be on, the keyboard is on the list itself
		[this.homeHost.scrollTop, this.list.scrollTop] = tops;
		if (hadFocus) this.nodes[this.indexOf(this.current)]?.focus({ preventScroll: true });
	}

	/** The rows in the document: what is in an open folder sits in a group of its own, which draws the folder's line. */
	private nested(): { home: HTMLElement[]; rest: HTMLElement[] } {
		const [home, rest]: HTMLElement[][] = [[], []];
		const later: (() => void)[] = [];
		const groups: HTMLElement[] = [];
		const box = this.draft?.row.element;
		box?.style.setProperty("--depth", "0");
		this.rows.forEach((r, i) => {
			const top = i < this.atHome ? home : rest;
			groups.length = r.depth;
			const into = groups[r.depth - 1];
			into ? into.append(this.nodes[i]) : top.push(this.nodes[i]);
			if (!r.open) return;
			const group = el("div", { class: "df-group", attrs: { role: "group" } });
			group.style.setProperty("--depth", String(r.depth));
			into ? into.append(group) : top.push(group);
			groups.push(group);
			if (this.draft && foldKey(this.draft.parent) === foldKey(r.path)) {
				box!.style.setProperty("--depth", String(r.depth + 1));
				later.push(() => group.append(box!)); // after what is in the folder
			} else if (!this.rows[i + 1] || this.rows[i + 1].depth <= r.depth) group.append(el("div", { class: "df-folder-empty sf-muted", text: "Empty" }));
		});
		for (const add of later) add();
		if (this.draft && this.draft.parent === "") rest.push(box!);
		return { home, rest };
	}

	private row(r: TreeRow): HTMLElement {
		const slot = r.kind === "file" ? this.hooks.where(r.path) : null;
		const node = el(
			"div",
			{
				class: `df-row${slot === "main" ? " is-here" : slot === "secondary" ? " is-beside" : ""}`,
				attrs: { role: "treeitem", "aria-label": r.name, ...(slot ? { "aria-description": `Open in the ${slot} editor` } : {}), "aria-level": String(r.depth + 1), "aria-selected": String(slot !== null), tabindex: r.path === this.current ? "0" : "-1", ...(r.kind === "folder" ? { "aria-expanded": String(r.open) } : {}) },
				dataset: { path: r.path, kind: r.kind },
				on: {
					click: (e) => {
						this.moveTo(r.path, false);
						if (r.kind === "folder") this.toggle(r);
						else if (e.detail < 2) this.choose(r, primaryModifier(e)); // a double-click is one choice, not "close, then open"
					},
					contextmenu: (e) => {
						e.preventDefault();
						this.moveTo(r.path, true);
						this.menu(r, e);
					},
				},
			},
			// As in storyForge's Codex: no chevron. A folder's icon follows its name, and the line beside its contents says that it is open.
			el("span", { class: "df-row-name", text: r.name }),
			r.within ? el("span", { class: "df-row-within", text: r.within }) : null,
			r.kind === "folder" ? icon("folder-filled") : null,
		);
		node.style.setProperty("--depth", String(r.depth));
		if (r.kind === "file") {
			// Which panel it is in, and a click swaps the two panels' documents. On one that isn't open, the button that opens it on the right.
			const mark = button({
				iconElement: icon(slot === "main" ? "in-main" : "in-secondary"),
				tooltip: slot ? "Swap Panels" : "Open in Secondary Editor",
				onClick: (e) => {
					e.stopPropagation();
					if (e.detail > 1) return; // a double-click is one choice, not "swap, then swap back"
					slot ? this.hooks.swap() : this.hooks.open("secondary", r.path);
				},
			});
			mark.classList.add("df-row-action");
			mark.tabIndex = -1; // by keyboard it is in the row's menu
			node.append(mark);
		}
		return node;
	}

	private menu(r: TreeRow, at: MouseEvent | HTMLElement): void {
		const reveal = { label: isWindows ? "Show in File Explorer" : "Reveal in Finder", onSelect: () => this.hooks.reveal(r.path) };
		const slot = r.kind === "file" ? this.hooks.where(r.path) : null;
		const home = this.isHome(r.path)
			? { label: "Move Out of Home", onSelect: () => this.arrange(takeFromHome(this.home, r.path)) }
			: { label: "Move to Home", onSelect: () => this.arrange(putAtHome(this.home, r.path, null)) };
		showMenu(
			r.kind === "folder"
				? [...this.newItems(r.path), { gap: true }, home, reveal]
				: [{ label: "Open in Main Editor", onSelect: () => this.hooks.open("main", r.path) }, { label: "Open in Secondary Editor", onSelect: () => this.hooks.open("secondary", r.path) }, ...(slot ? [{ label: "Swap Panels", onSelect: () => this.hooks.swap() }, { label: "Close", onSelect: () => this.hooks.close(slot) }] : []), { gap: true }, ...this.newItems(parentOf(r.path)), { gap: true }, home, reveal],
			menuPoint(at),
			{ label: r.name },
		);
	}

	private newItems(parent: string): MenuItem[] {
		return [{ label: "New Folder", onSelect: () => this.begin("folder", parent) }, { label: "New Page", onSelect: () => this.begin("file", parent) }];
	}

	private hostMenu(at: MouseEvent | HTMLElement): void {
		showMenu(this.newItems(""), menuPoint(at), { label: "Documents" });
	}

	/** Opens the box for a new page or folder's name, in the folder it will be in. */
	private begin(kind: NewKind, parent: string): void {
		const row = newEntryRow(kind, (typed) => newNameProblem(kind, parent, typed, this.entries), (name) => void this.finish(kind, parent, name));
		if (parent && !this.expanded.has(foldKey(parent))) {
			this.expanded.add(foldKey(parent));
			this.hooks.onArranged();
		}
		this.draft = { parent, row };
		this.draw();
		row.input.focus();
		row.element.scrollIntoView({ block: "nearest" });
	}

	private async finish(kind: NewKind, parent: string, name: string | null): Promise<void> {
		const typing = this.host.contains(document.activeElement);
		this.draft = null;
		const path = name === null ? null : newPath(kind, parent, name);
		if (path !== null && kind === "folder") this.kept.add(foldKey(path)); // before it is listed
		this.draw();
		if (path !== null && !(await this.hooks.create(kind, path))) return;
		if (path !== null && kind === "file") return this.hooks.open("main", path);
		if (path !== null) this.hooks.onArranged();
		// Back to the list, on the new folder if there is one.
		if (typing) this.moveTo(path ?? this.current ?? "", true);
	}

	/** A click or Return on a document. The one in the secondary editor closes, as a second click on a Codex entry does in storyForge; any other opens. */
	private choose(r: TreeRow, beside: boolean): void {
		if (this.hooks.where(r.path) === "secondary") this.hooks.close("secondary");
		else this.hooks.open(beside ? "secondary" : "main", r.path);
	}

	private toggle(r: TreeRow): void {
		const key = foldKey(r.path);
		if (!this.expanded.delete(key)) this.expanded.add(key);
		this.draw();
		this.hooks.onArranged();
	}

	private moveTo(path: string, focus: boolean): void {
		const from = this.nodes[this.indexOf(this.current)];
		if (from) from.tabIndex = -1;
		this.current = path;
		const to = this.nodes[this.indexOf(path)];
		if (!to) return;
		to.tabIndex = 0;
		if (focus) to.focus();
	}

	private onKey(e: KeyboardEvent): void {
		const i = this.indexOf(this.current);
		const r = this.rows[i];
		const wantsMenu = e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey);
		if (!r) {
			if (!wantsMenu) return;
			e.preventDefault();
			return this.hostMenu(this.host);
		}
		const go = (n: number): void => {
			const to = this.rows[Math.max(0, Math.min(this.rows.length - 1, n))];
			this.moveTo(to.path, true);
		};
		if (e.key === "ArrowDown") go(i + 1);
		else if (e.key === "ArrowUp") go(i - 1);
		else if (e.key === "Home") go(0);
		else if (e.key === "End") go(this.rows.length - 1);
		else if (e.key === "ArrowRight" && r.kind === "folder") r.open ? go(i + 1) : this.toggle(r);
		else if (e.key === "ArrowLeft") {
			if (r.open) this.toggle(r);
			else if (r.depth > 0) this.moveTo(parentOf(r.path), true);
		} else if (e.key === "Enter" || e.key === " ") r.kind === "folder" ? this.toggle(r) : this.choose(r, primaryModifier(e));
		else if (wantsMenu) this.menu(r, this.nodes[i]);
		else return;
		e.preventDefault();
	}
}
