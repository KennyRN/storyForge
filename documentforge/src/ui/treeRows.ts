/** What the file tree shows, worked out from the folder's listing. Pure. */
import { baseName, foldKey, parentOf } from "../../../shared/pathRules";
import type { FolderEntry } from "../folderBackend";

export interface TreeRow {
	path: string;
	/** As shown: a document without its ".md". Another ending (".markdown") stays, so two documents never look the same for want of it. */
	name: string;
	kind: "file" | "folder";
	/** 0 at the top. */
	depth: number;
	/** For a folder: whether what is in it is shown. */
	open: boolean;
	/** For one at home with the same name as another there: the folder it is in. */
	within?: string;
}

/** An order the author gave a folder's contents, by the folder's `foldKey`: the paths, top to bottom. */
export type Orders = ReadonlyMap<string, readonly string[]>;

const natural = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Every folder that leads to `path`, outermost first. */
export function foldersAbove(path: string): string[] {
	const out: string[] = [];
	for (let p = parentOf(path); p; p = parentOf(p)) out.unshift(p);
	return out;
}

const shownName = (e: FolderEntry): string => (e.kind === "file" ? baseName(e.path).replace(/\.md$/i, "") : baseName(e.path));

/** The usual order: folders, then documents, each from A to Z. */
export const inNameOrder = (list: readonly FolderEntry[]): FolderEntry[] => [...list].sort((a, b) => (a.kind === b.kind ? natural.compare(shownName(a), shownName(b)) : a.kind === "folder" ? -1 : 1));

/**
 * The rows to draw, top to bottom: in each folder its folders first, then its documents, in name order. A folder with no
 * document anywhere inside it is left out, unless it is one of `kept` (`foldKey`s), made here and still empty. `expanded` holds the open folders' `foldKey`s. `top` is the folder to begin in. A folder in
 * `orders` has its contents as listed there, and anything else after them.
 */
export function treeRows(entries: readonly FolderEntry[], expanded: ReadonlySet<string>, kept: ReadonlySet<string> = new Set(), top = "", orders: Orders = new Map()): TreeRow[] {
	const useful = new Set<string>();
	for (const e of entries) {
		const isKept = e.kind === "folder" && kept.has(foldKey(e.path));
		if (isKept) useful.add(e.path);
		if (isKept || e.kind === "file") for (const f of foldersAbove(e.path)) useful.add(f);
	}
	const inside = new Map<string, FolderEntry[]>();
	for (const e of entries) {
		if (e.kind === "folder" && !useful.has(e.path)) continue;
		const parent = parentOf(e.path);
		const list = inside.get(parent);
		if (list) list.push(e);
		else inside.set(parent, [e]);
	}
	const rows: TreeRow[] = [];
	const add = (parent: string, depth: number): void => {
		const sorted = inNameOrder(inside.get(parent) ?? []);
		const places = new Map(orders.get(foldKey(parent))?.map((p, i) => [foldKey(p), i]));
		const place = (e: FolderEntry): number => places.get(foldKey(e.path)) ?? places.size;
		if (places.size) sorted.sort((a, b) => place(a) - place(b));
		for (const e of sorted) {
			const name = shownName(e);
			const open = e.kind === "folder" && expanded.has(foldKey(e.path));
			rows.push({ path: e.path, name, kind: e.kind, depth, open });
			if (open) add(e.path, depth + 1);
		}
	};
	add(top, 0);
	return rows;
}
