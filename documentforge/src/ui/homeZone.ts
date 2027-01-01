/** The top of a notebook's list: what the author dragged there, in their order. It says only how the list is drawn; no file moves. Pure. */
import { foldKey, parentOf } from "../../../shared/pathRules";
import type { FolderEntry } from "../folderBackend";
import { foldersAbove, inNameOrder, type Orders, treeRows, type TreeRow } from "./treeRows";

/**
 * The rows at home, then the rest. What is at home shows only there, a folder with what is in it. Something gone from the disk isn't drawn,
 * but keeps its place in `home`, for a file saved by being deleted and written again. Two at home with the same name say which folder each is in.
 */
export function homeRows(entries: readonly FolderEntry[], home: readonly string[], expanded: ReadonlySet<string>, kept: ReadonlySet<string>, orders: Orders = new Map()): { home: TreeRow[]; rest: TreeRow[] } {
	if (!home.length) return { home: [], rest: treeRows(entries, expanded, kept) };
	const keys = new Set(home.map(foldKey));
	/** Which of `home` an entry is, or is in: the nearest. "" for none. */
	const homeOf = (path: string): string => {
		for (let p = path; p; p = parentOf(p)) if (keys.has(foldKey(p))) return foldKey(p);
		return "";
	};
	const parts = new Map<string, FolderEntry[]>();
	for (const e of entries) {
		const of = homeOf(e.path);
		const part = parts.get(of);
		part ? part.push(e) : parts.set(of, [e]);
	}
	// A folder whose only documents are at home is still a folder, to put them back in.
	const shown = new Set([...kept, ...keys]);
	for (const e of entries) if (keys.has(foldKey(e.path))) for (const f of foldersAbove(e.path)) shown.add(foldKey(f));
	const rows = home.flatMap((h) => {
		const part = parts.get(foldKey(h)) ?? [];
		const self = part.find((e) => foldKey(e.path) === foldKey(h));
		return self ? treeRows(part, expanded, shown, parentOf(self.path), orders) : [];
	});
	const tops = rows.filter((r) => r.depth === 0);
	for (const r of tops) r.within = tops.some((o) => o !== r && o.name === r.name) ? parentOf(r.path) : "";
	return { home: rows, rest: treeRows(parts.get("") ?? [], expanded, shown) };
}

/**
 * The order of what is in each folder at home, brought up to date: a folder new there starts from A to Z, and what is new in a folder goes last.
 * Something gone keeps its place, as in `home`; folders no longer at home are forgotten. Null when nothing changed.
 */
export function ordersNow(entries: readonly FolderEntry[], home: readonly string[], orders: Orders): Map<string, string[]> | null {
	const keys = new Set(home.map(foldKey));
	const isAtHome = (path: string): boolean => [path, ...foldersAbove(path)].some((p) => keys.has(foldKey(p)));
	const inside = new Map<string, FolderEntry[]>();
	if (keys.size)
		for (const e of entries) {
			const parent = parentOf(e.path);
			if (!parent || !isAtHome(parent)) continue;
			const list = inside.get(foldKey(parent));
			list ? list.push(e) : inside.set(foldKey(parent), [e]);
		}
	const now = new Map<string, string[]>();
	for (const [folder, list] of orders) if (isAtHome(folder)) now.set(folder, [...list]);
	let changed = now.size !== orders.size;
	for (const [folder, list] of inside) {
		const known = now.get(folder) ?? [];
		const has = new Set(known.map(foldKey));
		const added = inNameOrder(list.filter((e) => !has.has(foldKey(e.path)))).map((e) => e.path);
		if (!added.length) continue;
		now.set(folder, [...known, ...added]);
		changed = true;
	}
	return changed ? now : null;
}

/** `home` (or a folder's order) with `path` put before `before` (at the end when null, or when that isn't there), wherever it was. */
export function putAtHome(home: readonly string[], path: string, before: string | null): string[] {
	const same = (a: string, b: string): boolean => foldKey(a) === foldKey(b);
	if (before !== null && same(path, before)) return [...home];
	const others = home.filter((h) => !same(h, path));
	const at = before === null ? -1 : others.findIndex((h) => same(h, before));
	others.splice(at < 0 ? others.length : at, 0, path);
	return others;
}

export const takeFromHome = (home: readonly string[], path: string): string[] => home.filter((h) => foldKey(h) !== foldKey(path));
