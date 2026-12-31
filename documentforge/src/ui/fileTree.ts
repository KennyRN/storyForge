import { foldKey, parentOf } from "../../../shared/pathRules";
import { primaryModifier, isWindows } from "../../../shared/editor/platform";
import { button } from "../../../shared/kit/button";
import { el, fill } from "../../../shared/kit/dom";
import { menuPoint, showMenu } from "../../../shared/kit/menu";
import type { FolderEntry } from "../folderBackend";
import { icon } from "./icons";
import type { Slot } from "./editorPanels";
import { foldersAbove, treeRows, type TreeRow } from "./treeRows";

export interface FileTreeHooks {
	open(slot: Slot, path: string): void;
	/** Closes the panel's document. */
	close(slot: Slot): void;
	reveal(path: string): void;
	/** Which panel holds the document, if any. */
	where(path: string): Slot | null;
	/** A folder was opened or closed. */
	onExpand(): void;
}

/**
 * The document file tree. A click opens a document in the main editor, or closes the one in the secondary editor; the menu (right-click, or the menu key), the button on the
 * row and ⌘-click (Ctrl-click on Windows) open it in the secondary editor. Arrow keys move, as in any tree.
 */
export class FileTree {
	private entries: readonly FolderEntry[] = [];
	private expanded = new Set<string>();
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
		host.setAttribute("aria-label", "Documents");
		host.addEventListener("keydown", (e) => this.onKey(e));
	}

	setEntries(entries: readonly FolderEntry[]): void {
		this.entries = entries;
		this.draw();
	}

	expandedFolders(): string[] {
		return [...this.expanded];
	}

	setExpanded(folders: readonly string[]): void {
		this.expanded = new Set(folders.map(foldKey));
		this.draw();
	}

	/** Opens the folders above a document, so its row shows. */
	show(path: string): void {
		const before = this.expanded.size;
		for (const f of foldersAbove(path)) this.expanded.add(foldKey(f));
		this.draw();
		if (this.expanded.size !== before) this.hooks.onExpand();
		this.nodes[this.indexOf(path)]?.scrollIntoView({ block: "nearest" });
	}

	private indexOf(path: string | null): number {
		return path === null ? -1 : this.rows.findIndex((r) => foldKey(r.path) === foldKey(path));
	}

	draw(): void {
		const rows = treeRows(this.entries, this.expanded);
		const drawn = JSON.stringify(rows.map((r) => [r, r.kind === "file" && this.hooks.where(r.path)]));
		if (drawn === this.drawn) return;
		this.drawn = drawn;
		const hadFocus = this.host.contains(document.activeElement);
		const top = this.host.scrollTop;
		this.rows = rows;
		if (this.indexOf(this.current) < 0) this.current = this.rows[0]?.path ?? null;
		this.nodes = this.rows.map((r) => this.row(r));
		fill(this.host, ...this.nested(), this.rows.length === 0 ? el("p", { class: "df-tree-empty sf-muted", text: "There are no markdown documents in this folder." }) : null);
		this.host.scrollTop = top;
		if (hadFocus) this.nodes[this.indexOf(this.current)]?.focus({ preventScroll: true });
	}

	/** The rows in the document: what is in an open folder sits in a group of its own, which draws the folder's line. */
	private nested(): HTMLElement[] {
		const top: HTMLElement[] = [];
		const groups: HTMLElement[] = [];
		this.rows.forEach((r, i) => {
			groups.length = r.depth;
			const into = groups[r.depth - 1];
			into ? into.append(this.nodes[i]) : top.push(this.nodes[i]);
			if (!r.open) return;
			const group = el("div", { class: "df-group", attrs: { role: "group" } });
			group.style.setProperty("--depth", String(r.depth));
			into ? into.append(group) : top.push(group);
			groups.push(group);
		});
		return top;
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
			r.kind === "folder" ? icon("folder-filled") : null,
		);
		node.style.setProperty("--depth", String(r.depth));
		if (r.kind === "file") {
			// One button for the secondary editor: it opens the document there, and closes it again.
			const there = slot === "secondary";
			const beside = button({
				iconElement: icon("secondary", 14),
				tooltip: there ? "Close secondary editor" : "Open in secondary editor",
				onClick: (e) => {
					e.stopPropagation();
					there ? this.hooks.close("secondary") : this.hooks.open("secondary", r.path);
				},
			});
			beside.classList.add("df-row-action");
			beside.tabIndex = -1; // by keyboard it is in the row's menu
			node.append(beside);
		}
		return node;
	}

	private menu(r: TreeRow, at: MouseEvent | HTMLElement): void {
		const reveal = { label: isWindows ? "Show in File Explorer" : "Reveal in Finder", onSelect: () => this.hooks.reveal(r.path) };
		const slot = r.kind === "file" ? this.hooks.where(r.path) : null;
		showMenu(
			r.kind === "folder"
				? [reveal]
				: [{ label: "Open in main editor", onSelect: () => this.hooks.open("main", r.path) }, { label: "Open in secondary editor", onSelect: () => this.hooks.open("secondary", r.path) }, ...(slot ? [{ label: "Close", onSelect: () => this.hooks.close(slot) }] : []), { gap: true }, reveal],
			menuPoint(at),
			{ label: r.name },
		);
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
		this.hooks.onExpand();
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
		if (!r) return;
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
		else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) this.menu(r, this.nodes[i]);
		else return;
		e.preventDefault();
	}
}
