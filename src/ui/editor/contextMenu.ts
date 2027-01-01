import { spokenName } from "../../../shared/editor/typing/characterNames";
import { selectAll } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import { Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { classifyLinkTarget, codexLinkMarkdown } from "../../core/codexLinks";
import { touchesProtected } from "../../../shared/editor/typing/protectedText";
import { countWords } from "../../core/wordCount";
import { openCodexPicker } from "../kit/codexPicker";
import { openDialog } from "../kit/dialog";
import { el } from "../kit/dom";
import { menuPoint, showMenu, type MenuItem } from "../kit/menu";
import { isWindows } from "../../../shared/editor/platform";
import { nameProblem } from "../screens/renameCodex";
import { emphasisKeymap } from "../../../shared/editor/dressingView";
import { linkAt } from "../../../shared/editor/links";
import type { CodexLinkSource } from "./codexLinks";
import { insertInto } from "./lastWriting";
import { protectedAt } from "../../../shared/editor/protection";
import { menuRows, selectionLinkable, shortcutText, unlinked, whichMenu, wholeLink, type MenuKind, type Row, type RowContext } from "./contextMenuPlan";
import { isolateHistory } from "@codemirror/commands";

/**
 * What the right-click menu needs from the app (Brief 28). The editor host gives it for the chapter and for a Codex entry in the context panel;
 * the library side's texts get none, so they keep the system's menu (spelling is on there, decision 180).
 */
export interface EditorMenuHooks {
	/** False where the system's menu stays (the library side, where spelling is on, and for now the editing side). */
	active(): boolean;
	/** The chapter editor (all the rows) or a Codex entry (without the chapter rows and Typewriter Scrolling). */
	inChapter: boolean;
	typewriter(): { available: boolean; on: boolean };
	toggleTypewriter(): void;
	find(): void;
	specialCharacters(): string[];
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

/** Paste from a page-drawn menu would have to read the clipboard, which the webview asks the author to allow each time. Until that is ruled on, the row is greyed (Brief 28 §1). */
export const PASTE_FROM_MENU_WORKS = false;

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

const paragraphAt = (view: EditorView, pos: number): { from: number; to: number } => {
	const doc = view.state.doc;
	let first = doc.lineAt(pos);
	let last = first;
	while (first.number > 1 && doc.line(first.number - 1).text.trim() !== "") first = doc.line(first.number - 1);
	while (last.number < doc.lines && doc.line(last.number + 1).text.trim() !== "") last = doc.line(last.number + 1);
	return { from: first.from, to: last.to };
};

/** The extension: a right-click, the menu key and Shift-F10 open the app's own menu where the hooks say it applies. */
export function contextMenu(hooks: EditorMenuHooks, covered: () => boolean, links: CodexLinkSource | null): Extension {
	const open = (view: EditorView, pointer: { x: number; y: number; pos: number | null }): boolean => {
		const sel = view.state.selection.main;
		const probe = pointer.pos ?? sel.head;
		const link = linkAt(view.state, probe);
		const decided = whichMenu({ selection: { from: sel.from, to: sel.to }, pos: pointer.pos, link: link ? { from: link.from, to: link.to } : null });
		if (decided.caretTo !== null) view.dispatch({ selection: { anchor: decided.caretTo } });
		const kind: MenuKind = decided.kind;
		const readOnly = view.state.readOnly || !view.contentDOM.isContentEditable;
		const range = view.state.selection.main;
		const text = view.state.sliceDoc(range.from, range.to);
		const prot = protectedAt(view.state, range.head);
		const linkable = range.from !== range.to && selectionLinkable(text, !prot || touchesProtected(prot, range.from, range.to) || hasLinkLike(view, range.from, range.to));
		const target = link && links ? classifyLinkTarget(links.fromFile, link.target, links.world()) : null;
		const entryPath = target && target.kind === "codex" ? target.path : null;
		const tw = hooks.typewriter();
		const nb = hooks.neighbours();
		const ctx: RowContext = {
			kind,
			inChapter: hooks.inChapter,
			readOnly,
			typewriterOn: tw.on,
			typewriterAvailable: tw.available,
			hasPrevious: nb.previous,
			hasNext: nb.next,
			canAddChapter: nb.canAdd,
			linkable,
			linkIsEntry: entryPath !== null && links?.live === true,
			wordsInSelection: countWords(text),
			hasEntries: !!links && links.entries().some((e) => !e.archived),
			pasteWorks: PASTE_FROM_MENU_WORKS,
		};

		const insertLink = (from: number, to: number, words: string, entry: string): void => {
			if (!links) return;
			view.dispatch({ changes: { from, to, insert: codexLinkMarkdown(links.fromFile, entry, words) }, userEvent: "input.type", annotations: isolateHistory.of("full"), scrollIntoView: true });
			view.focus();
		};
		const snapshot = { from: range.from, to: range.to, text };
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

		const takeWholeLink = (command: "cut" | "copy"): void => {
			view.focus();
			const before = view.state.selection.main;
			const own = link && kind === "link" && before.from === before.to;
			if (own && link) view.dispatch({ selection: { anchor: link.from, head: link.to } });
			document.execCommand(command);
			if (own && command === "copy") view.dispatch({ selection: { anchor: before.anchor, head: before.head } });
		};
		const clip = (command: "cut" | "copy"): void => {
			if (kind === "link") return takeWholeLink(command);
			view.focus();
			document.execCommand(command);
		};

		const run = (id: Row["id"]): void => {
			switch (id) {
				case "select-paragraph": {
					const p = paragraphAt(view, view.state.selection.main.head);
					view.dispatch({ selection: { anchor: p.from, head: p.to } });
					view.focus();
					return;
				}
				case "select-all":
					view.focus();
					selectAll(view);
					return;
				case "find":
					hooks.find();
					return;
				case "typewriter":
					hooks.toggleTypewriter();
					return;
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
				case "cut":
				case "copy":
					return clip(id);
				case "bold":
				case "italic":
					view.focus();
					emphasisKeymap[id === "bold" ? 0 : 1].run(view);
					return;
				case "open-entry":
					if (entryPath && links) links.open(entryPath);
					return;
				case "show-in-codex":
					if (entryPath) hooks.showInCodex(entryPath);
					return;
				case "remove-link":
					if (link) {
						const words = unlinked(wholeLink(view.state.doc.toString(), link));
						view.dispatch({ changes: { from: link.from, to: link.to, insert: words }, userEvent: "input.format", annotations: isolateHistory.of("full") });
						view.focus();
					}
					return;
				default:
			}
		};

		const characters = hooks.specialCharacters();
		const items: MenuItem[] = [];
		for (const row of menuRows(ctx)) {
			if (row.gapBefore) items.push({ gap: true });
			if (row.quiet) {
				items.push({ label: row.label, quiet: true });
				continue;
			}
			const item: MenuItem = {
				label: row.label,
				...(row.shortcut ? { shortcut: shortcutText(row.shortcut, isWindows) } : {}),
				...(row.checked !== undefined ? { checked: row.checked } : {}),
				...(row.disabled ? { disabled: true, ...(row.reason ? { title: row.reason } : {}) } : {}),
				...(row.id === "special-characters"
					? {
							submenu: characters.length
								? characters.map((c): MenuItem => ({ label: c, title: spokenName(c), onSelect: () => insertInto(view, c) }))
								: [{ label: "None: add some in Settings", disabled: true }],
						}
					: { onSelect: () => run(row.id) }),
			};
			items.push(item);
		}
		showMenu(items, { x: pointer.x, y: pointer.y }, { label: "Text", returnTo: view.contentDOM });
		return true;
	};

	return [
		EditorView.domEventHandlers({
			contextmenu(event, view) {
				if (!hooks.active()) return false;
				event.preventDefault();
				if (covered()) return true;
				const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
				return open(view, { x: event.clientX, y: event.clientY, pos });
			},
		}),
		// From the keyboard: the menu key and Shift-F10 open the menu that fits, at the caret.
		Prec.high(
			keymap.of(
				["ContextMenu", "Shift-F10"].map((key) => ({
					key,
					run: (view: EditorView) => {
						if (!hooks.active() || covered()) return false;
						const at = view.coordsAtPos(view.state.selection.main.head);
						const p = at ? { x: at.left, y: at.bottom } : menuPoint(view.contentDOM);
						return open(view, { ...p, pos: null });
					},
				})),
			),
		),
	];
}
