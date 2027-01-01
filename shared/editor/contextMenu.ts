import { isolateHistory, selectAll } from "@codemirror/commands";
import { Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { menuPoint, showMenu, type MenuItem } from "../kit/menu";
import { countWords } from "../wordCount";
import { type MenuKind, type Row, shortcutText, textMenuRows, type TextRowId, unlinked, whichMenu, wholeLink } from "./contextMenuPlan";
import { emphasisKeymap } from "./dressingView";
import { insertInto } from "./insertText";
import { linkAt } from "./links";
import { isWindows } from "./platform";
import { spokenName } from "./typing/characterNames";

/** Where a menu opened: what was clicked, and what is selected now. */
export interface MenuPlace {
	view: EditorView;
	kind: MenuKind;
	readOnly: boolean;
	selection: { from: number; to: number; text: string };
	/** The link under the click, or from the keyboard the one at the caret. */
	link: { target: string; from: number; to: number } | null;
}

/** What the right-click menu needs from the app (Brief 28). An editor that is given none keeps the system's menu. */
export interface TextMenuHooks {
	/** False where the system's menu stays. */
	active(): boolean;
	/** Typewriter scrolling in this editor; null where it has none. */
	typewriter(): { available: boolean; on: boolean } | null;
	toggleTypewriter(): void;
	find(): void;
	specialCharacters(): readonly string[];
	/** The app's own rows for this place, and what they do. */
	own?(at: MenuPlace): { rows: readonly Row[]; run(id: string): void };
}

/** Paste from a page-drawn menu would have to read the clipboard, which the webview asks the author to allow each time. Until that is ruled on, the row is greyed (Brief 28 §1). */
export const PASTE_FROM_MENU_WORKS = false;

const paragraphAt = (view: EditorView, pos: number): { from: number; to: number } => {
	const doc = view.state.doc;
	let first = doc.lineAt(pos);
	let last = first;
	while (first.number > 1 && doc.line(first.number - 1).text.trim() !== "") first = doc.line(first.number - 1);
	while (last.number < doc.lines && doc.line(last.number + 1).text.trim() !== "") last = doc.line(last.number + 1);
	return { from: first.from, to: last.to };
};

/** The extension: a right-click, the menu key and Shift-F10 open the app's own menu where the hooks say it applies. */
export function contextMenu(hooks: TextMenuHooks, covered: () => boolean = () => false): Extension {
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
		const own = hooks.own?.({ view, kind, readOnly, selection: { from: range.from, to: range.to, text }, link });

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

		const run: Record<Exclude<TextRowId, "paste" | "special-characters" | "word-count">, () => void> = {
			"select-paragraph": () => {
				const p = paragraphAt(view, view.state.selection.main.head);
				view.dispatch({ selection: { anchor: p.from, head: p.to } });
				view.focus();
			},
			"select-all": () => {
				view.focus();
				selectAll(view);
			},
			find: () => hooks.find(),
			typewriter: () => hooks.toggleTypewriter(),
			cut: () => clip("cut"),
			copy: () => clip("copy"),
			bold: () => emphasise(0),
			italic: () => emphasise(1),
			"remove-link": () => {
				if (!link) return;
				const words = unlinked(wholeLink(view.state.doc.toString(), link));
				view.dispatch({ changes: { from: link.from, to: link.to, insert: words }, userEvent: "input.format", annotations: isolateHistory.of("full") });
				view.focus();
			},
		};
		const emphasise = (which: 0 | 1): void => {
			view.focus();
			emphasisKeymap[which].run(view);
		};

		const characters = hooks.specialCharacters();
		const items: MenuItem[] = [];
		for (const row of textMenuRows({ kind, readOnly, typewriter: hooks.typewriter(), wordsInSelection: countWords(text), pasteWorks: PASTE_FROM_MENU_WORKS }, own?.rows)) {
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
					: { onSelect: () => (row.id in run ? run[row.id as keyof typeof run]() : own?.run(row.id)) }),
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
