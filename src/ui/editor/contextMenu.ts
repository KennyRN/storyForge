import { isolateHistory } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import type { EditorView } from "@codemirror/view";
import type { MenuPlace, TextMenuHooks } from "../../../shared/editor/contextMenu";
import { protectedAt } from "../../../shared/editor/protection";
import { touchesProtected } from "../../../shared/editor/typing/protectedText";
import { classifyLinkTarget, codexLinkMarkdown } from "../../core/codexLinks";
import { openCodexPicker } from "../kit/codexPicker";
import { openDialog } from "../kit/dialog";
import { el } from "../kit/dom";
import { nameProblem } from "../screens/renameCodex";
import type { CodexLinkSource } from "./codexLinks";
import { ownRows, selectionLinkable } from "./contextMenuPlan";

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

const hasLinkLike = (view: EditorView, from: number, to: number): boolean => {
	let found = false;
	syntaxTree(view.state).iterate({
		from,
		to,
		enter(node) {
			if (node.name === "Link" || node.name === "Image" || node.name === "URL" || node.name === "Autolink") found = true;
			return !found;
		},
	});
	return found;
};

/** The chapter and Codex rows, and what they do. */
export function ownMenu(hooks: OwnMenuHooks, links: CodexLinkSource | null): NonNullable<TextMenuHooks["own"]> {
	return ({ view, kind, readOnly, selection: snapshot, link }: MenuPlace) => {
		const { from, to, text } = snapshot;
		const prot = protectedAt(view.state, view.state.selection.main.head);
		const linkable = from !== to && selectionLinkable(text, !prot || touchesProtected(prot, from, to) || hasLinkLike(view, from, to));
		const target = link && links ? classifyLinkTarget(links.fromFile, link.target, links.world()) : null;
		const entryPath = target && target.kind === "codex" ? target.path : null;
		const nb = hooks.neighbours();

		const insertLink = (from: number, to: number, words: string, entry: string): void => {
			if (!links) return;
			view.dispatch({ changes: { from, to, insert: codexLinkMarkdown(links.fromFile, entry, words) }, userEvent: "input.type", annotations: isolateHistory.of("full"), scrollIntoView: true });
			view.focus();
		};
		const stillThere = (): boolean => view.state.sliceDoc(snapshot.from, snapshot.to) === snapshot.text;

		const linkToEntry = (): void => {
			if (!links) return;
			const entries = links.entries().filter((e) => !e.archived);
			openCodexPicker({
				title: "Link to Codex Entry",
				entries: entries.map((e) => ({ path: e.path, name: e.name })),
				selected: [],
				multi: false,
				emptyText: "The Codex has no entries yet.",
				exists: () => true,
				onApply: (chosen) => {
					const entry = chosen[0];
					if (!entry || !stillThere()) return;
					insertLink(snapshot.from, snapshot.to, snapshot.text || entry.name, entry.path);
				},
			});
		};

		const newEntry = (): void => {
			if (!links) return;
			const input = el("input", { class: "sf-field", attrs: { type: "text", "aria-label": "Name of the new Codex entry", spellcheck: "false" } });
			input.value = snapshot.text.trim();
			const problem = el("div", { class: "sf-rename-problem", attrs: { role: "alert" } });
			const body = el("div", {}, el("p", { text: "Make a Codex entry from these words and link them to it." }), input, problem);
			let dialog: ReturnType<typeof openDialog>;
			const check = (): string | null => {
				const p = nameProblem(input.value, "\u0000");
				problem.textContent = input.value.trim() && p ? p : "";
				return p;
			};
			const chooseExisting = (name: string): void => {
				const existing = links.entries().find((e) => e.name.trim().toLowerCase() === name.trim().toLowerCase());
				dialog.close();
				if (!existing || !stillThere()) return;
				openDialog({
					title: "That entry exists",
					key: "new-entry-exists",
					body: el("p", { text: `There is already an entry called “${existing.name}”. Link these words to it instead?` }),
					buttons: [{ label: "Cancel", kind: "quiet" }, { label: "Link to it", kind: "primary", onClick: () => insertLink(snapshot.from, snapshot.to, snapshot.text, existing.path) }],
				});
			};
			const make = async (): Promise<boolean> => {
				if (check() !== null) return false;
				const name = input.value.trim().replace(/\.md$/i, "");
				if (hooks.nameTaken(name)) return chooseExisting(name), false;
				// The entry is made first: if that fails the chapter is untouched. The words stay as written whatever name was typed.
				const path = await hooks.createEntry(name);
				if (!path) return false;
				if (stillThere()) insertLink(snapshot.from, snapshot.to, snapshot.text, path);
				hooks.openEntry(path);
				return true;
			};
			dialog = openDialog({
				title: "New Codex Entry",
				key: "new-entry",
				body,
				buttons: [{ label: "Cancel", kind: "quiet" }, { label: "Create and link", kind: "primary", onClick: make }],
				focus: () => input,
			});
			input.addEventListener("input", check);
			input.addEventListener("keydown", (e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					void make().then((ok) => ok && dialog.close());
				}
			});
			input.select();
		};

		const run = (id: string): void => {
			switch (id) {
				case "link-to-entry":
					return linkToEntry();
				case "new-entry":
					return newEntry();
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
