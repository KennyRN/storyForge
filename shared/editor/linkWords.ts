import { isolateHistory } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import type { EditorView } from "@codemirror/view";
import { openDialog } from "../kit/dialog";
import { el } from "../kit/dom";
import { openPicker } from "../kit/picker";
import type { MenuPlace } from "./contextMenu";
import { selectionLinkable } from "./contextMenuPlan";
import { linkMarkdown } from "./linkMarkdown";
import { protectedAt } from "./protection";
import { touchesProtected } from "./typing/protectedText";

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

/** Whether the selected words can become a link. */
export function wordsLinkable(view: EditorView, { from, to, text }: MenuPlace["selection"]): boolean {
	const prot = protectedAt(view.state, view.state.selection.main.head);
	return from !== to && selectionLinkable(text, !prot || touchesProtected(prot, from, to) || hasLinkLike(view, from, to));
}

export interface LinkTargetFile {
	path: string;
	name: string;
}

/** What the words can be linked to: storyForge's Codex entries, documentForge's pages. */
export interface LinkWordsHooks {
	/** The file the words are in: the link is relative to it. */
	fromFile: string;
	/** What is offered, in order. */
	entries(): readonly LinkTargetFile[];
	/** The one a typed name already belongs to. */
	named(name: string): LinkTargetFile | null;
	/** What is wrong with a name, in words, or null. */
	problem(name: string): string | null;
	taken(name: string): boolean;
	/** Creates it, and gives its path; null when it failed (a notice says why). */
	create(name: string): Promise<string | null>;
	/** Opens it beside the text, once the words are linked to it. */
	open(path: string): void;
	says: { linkTitle: string; none: string; newTitle: string; newText: string; nameLabel: string; existsTitle: string; exists(name: string): string };
}

/** The right-click menu's two ways to link the selected words: to something there is, and to something new that is named after them (Brief 28). */
export function linkWords(view: EditorView, snapshot: MenuPlace["selection"], hooks: LinkWordsHooks): { link(): void; create(): void } {
	const { says } = hooks;
	const stillThere = (): boolean => view.state.sliceDoc(snapshot.from, snapshot.to) === snapshot.text;
	const insertLink = (path: string): void => {
		view.dispatch({ changes: { from: snapshot.from, to: snapshot.to, insert: linkMarkdown(hooks.fromFile, path, snapshot.text) }, userEvent: "input.type", annotations: isolateHistory.of("full"), scrollIntoView: true });
		view.focus();
	};

	const link = (): void =>
		openPicker({
			title: says.linkTitle,
			entries: hooks.entries().map((e) => ({ path: e.path, name: e.name })),
			selected: [],
			multi: false,
			emptyText: says.none,
			exists: () => true,
			onApply: ([entry]) => {
				if (entry && stillThere()) insertLink(entry.path);
			},
		});

	const create = (): void => {
		const input = el("input", { class: "sf-field", attrs: { type: "text", "aria-label": says.nameLabel, spellcheck: "false" } });
		input.value = snapshot.text.trim();
		const problem = el("div", { class: "sf-rename-problem", attrs: { role: "alert" } });
		const body = el("div", {}, el("p", { text: says.newText }), input, problem);
		let dialog: ReturnType<typeof openDialog>;
		const check = (): string | null => {
			const p = hooks.problem(input.value);
			problem.textContent = input.value.trim() && p ? p : "";
			return p;
		};
		const chooseExisting = (name: string): void => {
			const existing = hooks.named(name);
			dialog.close();
			if (!existing || !stillThere()) return;
			openDialog({
				title: says.existsTitle,
				key: "new-entry-exists",
				body: el("p", { text: says.exists(existing.name) }),
				buttons: [{ label: "Cancel", kind: "quiet" }, { label: "Link to it", kind: "primary", onClick: () => insertLink(existing.path) }],
			});
		};
		const make = async (): Promise<boolean> => {
			if (check() !== null) return false;
			const name = input.value.trim().replace(/\.md$/i, "");
			if (hooks.taken(name)) return chooseExisting(name), false;
			// It is made first: if that fails the text is untouched. The words stay as written whatever name was typed.
			const path = await hooks.create(name);
			if (!path) return false;
			if (stillThere()) insertLink(path);
			hooks.open(path);
			return true;
		};
		dialog = openDialog({
			title: says.newTitle,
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
	return { link, create };
}
