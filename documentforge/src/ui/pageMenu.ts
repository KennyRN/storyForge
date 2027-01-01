import type { TextMenuHooks } from "../../../shared/editor/contextMenu";
import { CROSSES, READ_ONLY, type Row } from "../../../shared/editor/contextMenuPlan";
import { linkWords, wordsLinkable } from "../../../shared/editor/linkWords";
import type { EditorLinks } from "../../../shared/editor/links";
import { baseName, foldKey, parentOf } from "../../../shared/pathRules";
import type { FolderEntry } from "../folderBackend";
import { newNameProblem, newPath } from "./newEntry";
import { inNameOrder } from "./treeRows";

export interface PageMenuHooks {
	/** The document the text is in. A new page goes in the same folder. */
	fromFile: string;
	entries(): readonly FolderEntry[];
	create(path: string): Promise<boolean>;
	/** Opens a page in the other panel, without leaving this one. */
	openBeside(path: string): void;
	links: EditorLinks;
}

/** The notebook's pages, from A to Z. Two with the same name each say which folder they are in. */
export function pagesToLink(entries: readonly FolderEntry[], fromFile: string): { path: string; name: string }[] {
	const pages = inNameOrder(entries.filter((e) => e.kind === "file" && foldKey(e.path) !== foldKey(fromFile))).map((e) => ({ path: e.path, name: baseName(e.path).replace(/\.md$/i, "") }));
	return pages.map((p) => (pages.some((q) => q !== p && foldKey(q.name) === foldKey(p.name)) ? { ...p, name: `${p.name} (${parentOf(p.path) || "top of the notebook"})` } : p));
}

/** documentForge's own rows in the right-click menu: what storyForge has for its Codex, for the notebook's pages. */
export function pageMenu(hooks: PageMenuHooks): NonNullable<TextMenuHooks["own"]> {
	return ({ view, kind, readOnly, selection, link }) => {
		if (kind === "caret") return { rows: [], run: () => undefined };
		if (kind === "link") {
			const live = link !== null && hooks.links.look?.(link.target).kind === "live";
			return { rows: [{ id: "open-link", label: "Open Link", shortcut: "⌘↩", ...(live ? {} : { disabled: true, reason: "This link doesn't lead anywhere." }) }], run: () => link && hooks.links.open(link.target) };
		}
		const folder = parentOf(hooks.fromFile);
		const pages = pagesToLink(hooks.entries(), hooks.fromFile);
		const at = (name: string): FolderEntry | undefined => hooks.entries().find((e) => foldKey(e.path) === foldKey(newPath("file", folder, name)));
		const words = linkWords(view, selection, {
			fromFile: hooks.fromFile,
			entries: () => pages,
			named: (name) => {
				const e = at(name);
				return e ? { path: e.path, name: name.trim() } : null;
			},
			// One that is there already is offered instead, so it isn't a problem here.
			problem: (name) => newNameProblem("file", folder, name, []),
			taken: (name) => at(name) !== undefined,
			create: async (name) => {
				const path = newPath("file", folder, name);
				return (await hooks.create(path)) ? path : null;
			},
			open: (path) => hooks.openBeside(path),
			says: {
				linkTitle: "Link to Page",
				none: "There are no other pages in this notebook yet.",
				newTitle: "New Page",
				newText: "Make a page from these words and link them to it.",
				nameLabel: "Name of the new page",
				existsTitle: "That page exists",
				exists: (name) => `There is already a page called “${name}” in this folder. Link these words to it instead?`,
			},
		});
		const why = readOnly ? READ_ONLY : wordsLinkable(view, selection) ? null : CROSSES;
		const unless = (reason: string | null, r: Row): Row => (reason === null ? r : { ...r, disabled: true, reason });
		return {
			rows: [unless(why ?? (pages.length ? null : "There are no other pages in this notebook yet."), { id: "link-to-page", label: "Link to Page…" }), unless(why, { id: "new-page", label: "New Page…" })],
			run: (id) => (id === "link-to-page" ? words.link() : words.create()),
		};
	};
}
