import type { MenuPlace, TextMenuHooks } from "../../../shared/editor/contextMenu";
import { linkWords, wordsLinkable } from "../../../shared/editor/linkWords";
import { classifyLinkTarget } from "../../core/codexLinks";
import { nameProblem } from "../screens/renameCodex";
import type { CodexLinkSource } from "./codexLinks";
import { ownRows } from "./contextMenuPlan";

/** What storyForge's own rows of the right-click menu need from the app (Brief 28); the menu itself is the shared editor's. */
export interface OwnMenuHooks {
	/** The chapter editor (all the rows) or a Codex entry (without the chapter rows). */
	inChapter: boolean;
	neighbours(): { previous: boolean; next: boolean; canAdd: boolean };
	go(which: "previous" | "next"): void;
	newChapter(): void;
	showInCodex(path: string): void;
	nameTaken(name: string): boolean;
	/** Creates the entry; null when it failed (a notice says why). */
	createEntry(name: string): Promise<string | null>;
	/** Opens an entry in the context panel (the storytelling side's route). */
	openEntry(path: string): void;
}

/** The chapter and Codex rows, and what they do. */
export function ownMenu(hooks: OwnMenuHooks, links: CodexLinkSource | null): NonNullable<TextMenuHooks["own"]> {
	return ({ view, kind, readOnly, selection: snapshot, link }: MenuPlace) => {
				const linkable = wordsLinkable(view, snapshot);
		const target = link && links ? classifyLinkTarget(links.fromFile, link.target, links.world()) : null;
		const entryPath = target && target.kind === "codex" ? target.path : null;
		const nb = hooks.neighbours();

		const words = links
			? linkWords(view, snapshot, {
					fromFile: links.fromFile,
					entries: () => links.entries().filter((e) => !e.archived),
					named: (name) => links.entries().find((e) => e.name.trim().toLowerCase() === name.trim().toLowerCase()) ?? null,
					problem: (name) => nameProblem(name, "\u0000"),
					taken: (name) => hooks.nameTaken(name),
					create: (name) => hooks.createEntry(name),
					open: (path) => hooks.openEntry(path),
					says: {
						linkTitle: "Link to Codex Entry",
						none: "The Codex has no entries yet.",
						newTitle: "New Codex Entry",
						newText: "Make a Codex entry from these words and link them to it.",
						nameLabel: "Name of the new Codex entry",
						existsTitle: "That entry exists",
						exists: (name) => `There is already an entry called “${name}”. Link these words to it instead?`,
					},
				})
			: null;

		const run = (id: string): void => {
			switch (id) {
				case "link-to-entry":
					return words?.link();
				case "new-entry":
					return words?.create();
				case "previous-chapter":
					return hooks.go("previous");
				case "next-chapter":
					return hooks.go("next");
				case "new-chapter":
					return hooks.newChapter();
				case "open-entry":
					if (entryPath && links) links.open(entryPath);
					return;
				case "show-in-codex":
					if (entryPath) hooks.showInCodex(entryPath);
					return;
				default:
			}
		};
		const rows = ownRows({ kind, inChapter: hooks.inChapter, readOnly, hasPrevious: nb.previous, hasNext: nb.next, canAddChapter: nb.canAdd, linkable, linkIsEntry: entryPath !== null && links?.live === true, hasEntries: !!links && links.entries().some((e) => !e.archived) });
		return { rows, run };
	};
}
