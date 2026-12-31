import { Annotation, Compartment, EditorState, Transaction, type ChangeSet } from "@codemirror/state";
import { EditorView, drawSelection, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, redo, undo } from "@codemirror/commands";
import { redoKeymap } from "./redoKeymap";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import type { ProseSession } from "../../core/proseWriter";
import type { EditOrigin } from "../../core/sessions";
import { contextMenu, type EditorMenuHooks } from "./contextMenu";
import { emphasisKeymap, prose } from "./dressingView";
import { editMarks } from "./editMarks";
import { codexLinks, type EditorLinks } from "./codexLinks";
import { typewriter } from "./typewriter";
import type { TypewriterLine } from "../../app/settings";
import { typingAids, type TypingEditorOptions } from "./typingAids";

/**
 * Where a transaction came from, by CodeMirror's user events. Anything it doesn't name is typing (IME composition and
 * dictation arrive as `input.type.compose` or plain `input.type`), so an unknown origin never flags a paste.
 */
export function originOf(tr: Transaction): EditOrigin {
	if (tr.isUserEvent("input.paste")) return "paste";
	if (tr.isUserEvent("input.drop")) return "drop";
	if (tr.isUserEvent("delete.cut")) return "cut";
	if (tr.isUserEvent("undo")) return "undo";
	if (tr.isUserEvent("redo")) return "redo";
	if (tr.isUserEvent("delete")) return "delete";
	if (tr.isUserEvent("input")) return "type";
	return "other";
}

/** The origin of an update: the first transaction that is not a reload (a paste outranks typing within one update). */
export function originOfUpdate(transactions: readonly Transaction[]): EditOrigin {
	const rank: EditOrigin[] = ["paste", "drop", "undo", "redo", "cut", "delete", "type", "other"];
	const origins = transactions.filter((t) => t.docChanged).map(originOf);
	return rank.find((o) => origins.includes(o)) ?? "type";
}

/** Marks a change that came from the writer (a reload from disk), so the editor does not hand it back as typing. */
export const fromWriter = Annotation.define<boolean>();

const common = [
	history(),
	drawSelection(),
	EditorView.lineWrapping,
	EditorView.contentAttributes.of({ autocorrect: "off", autocapitalize: "off", "aria-label": "Text" }),
	search({ top: true }),
	prose(),
	editMarks,
	keymap.of([...emphasisKeymap, ...searchKeymap, ...redoKeymap, ...historyKeymap, ...defaultKeymap]),
];

/**
 * The webview's own spelling and grammar marks, on or off for one editor. The attribute is on the whole editor as well as its text, so the find
 * and replace boxes follow it too. An editor that doesn't ask (the theme mode's specimen, a read-only view) has them off.
 */
const spelling = (on: boolean) => [EditorView.contentAttributes.of({ spellcheck: String(on) }), EditorView.editorAttributes.of({ spellcheck: String(on) })];

export interface MountedEditor {
	view: EditorView;
	/** Typewriter scrolling, at a height or off (null). Only a chapter's editor has it. */
	setTypewriter?(line: TypewriterLine | null): void;
	/** Spelling and grammar marks on or off, live (the editing side checks the chapter; the storytelling side doesn't). */
	setSpelling?(on: boolean): void;
	destroy(): void;
}

/**
 * One editor for one writing session: the session's body is the document (the frontmatter is never shown).
 * Typing goes to `session.setBody`; a reload from disk arrives as the minimal edit and is applied without
 * touching undo history or the caret (decision 21).
 */
/** Tells a watcher (the context panel's read-only copy of the chapter) that the document changed: the change, and the length it applies to. */
export type TextUpdate = (changes: ChangeSet, lengthBefore: number) => void;

export function mountSessionEditor(parent: HTMLElement, session: ProseSession, options: { covered?: () => boolean; typing?: () => TypingEditorOptions; links?: EditorLinks; onUpdate?: TextUpdate; spelling?: boolean; typewriter?: TypewriterLine | null; menu?: EditorMenuHooks } = {}): MountedEditor {
	const spellingSlot = new Compartment();
	const writer = options.typewriter === undefined ? null : typewriter(options.typewriter);
	const view: EditorView = new EditorView({
		parent,
		dispatchTransactions: (trs: readonly Transaction[]) => {
			if (options.covered?.() && trs.some((t) => t.docChanged && !t.annotation(fromWriter))) return;
			view.update(trs);
		},
		state: EditorState.create({
			doc: session.body,
			extensions: [
				...common,
				...(writer ? [writer.extension] : []),
				...(options.menu ? [contextMenu(options.menu, () => options.covered?.() === true)] : []),
				spellingSlot.of(spelling(options.spelling === true)),
				// The typing aids (docs/typing-aids.md): they only react to the author's own typing, each change its own undo step.
				...(options.typing ? [typingAids(options.typing, { links: options.links })] : options.links ? [codexLinks(options.links, null)] : []),
				// While an overview covers this editor it refuses every change that isn't a reload from disk, whatever its
				// source (decision 36). Two walls, because the history commands skip transaction filters: the browser's own
				// input (WebKit's undo and redo, a drop, a spellcheck correction, dictation) is stopped before it touches the
				// page, and any transaction that still reaches the view is dropped. `inert` keeps focus and keys out as well.
				EditorView.domEventHandlers({ beforeinput: () => options.covered?.() === true }),
				EditorView.updateListener.of((update) => {
					if (!update.docChanged) return;
					// Every change to the document, the author's or a reload from disk, is also told to a watcher of the text (a read-only view).
					options.onUpdate?.(update.changes, update.startState.doc.length);
					if (update.transactions.some((t) => t.annotation(fromWriter))) return;
					session.setBody(update.state.doc.toString(), originOfUpdate(update.transactions));
				}),
			],
		}),
	});
	const off = session.onReload((e) => {
		if (!e.edit && view.state.doc.toString() === e.body) return;
		const apply = (spec: { from: number; to: number; insert: string }) => view.dispatch({ changes: spec, annotations: [fromWriter.of(true), Transaction.addToHistory.of(false)] });
		if (e.edit && e.edit.to <= view.state.doc.length) apply(e.edit);
		// Belt and braces: whatever the edit did, the document must now be the writer's body.
		if (view.state.doc.toString() !== e.body) apply({ from: 0, to: view.state.doc.length, insert: e.body });
	});
	return {
		view,
		setSpelling: (on: boolean) => view.dispatch({ effects: spellingSlot.reconfigure(spelling(on)) }),
		...(writer ? { setTypewriter: (line: TypewriterLine | null) => writer.set(view, line) } : {}),
		destroy() {
			off();
			view.destroy();
		},
	};
}

/**
 * The theme mode's specimen (Brief 25 §2.5): the chapter editor's own extensions (the typing aids, the dressing, find and the links) over a
 * piece of text that belongs to nobody. Editable, in memory only: it takes no `ProseSession`, imports no writer and no tracker, and reports
 * nothing to either. An architecture test keeps it so.
 */
export function mountSpecimenEditor(parent: HTMLElement, body: string, options: { typing?: () => TypingEditorOptions; links?: EditorLinks; onUpdate?: TextUpdate } = {}): MountedEditor {
	const view = new EditorView({
		parent,
		state: EditorState.create({ doc: body, extensions: [...common, spelling(false), EditorView.updateListener.of((u) => u.docChanged && options.onUpdate?.(u.changes, u.startState.doc.length)), ...(options.typing ? [typingAids(options.typing, { links: options.links })] : options.links ? [codexLinks(options.links, null)] : [])] }),
	});
	return { view, destroy: () => view.destroy() };
}

/** A read-only view of text that has no session (an archived note, a project made by a newer storyForge). */
export function mountReadOnlyEditor(parent: HTMLElement, body: string, options: { onUpdate?: TextUpdate } = {}): MountedEditor {
	const view = new EditorView({
		parent,
		state: EditorState.create({ doc: body, extensions: [...common, spelling(false), EditorState.readOnly.of(true), EditorView.editable.of(false), EditorView.updateListener.of((u) => u.docChanged && options.onUpdate?.(u.changes, u.startState.doc.length))] }),
	});
	return { view, destroy: () => view.destroy() };
}

/** ⌘F: the find panel. */
export function openFind(view: EditorView): void {
	openSearchPanel(view);
}

/** ⌥⌘F: the find panel with the replace field focused (read-only editors have none, so this is find). */
export function openFindReplace(view: EditorView): void {
	openSearchPanel(view);
	const replace = view.dom.querySelector<HTMLInputElement>(".cm-search input[name=replace]");
	(replace ?? view.dom.querySelector<HTMLInputElement>(".cm-search input[name=search]"))?.focus();
}

export { undo, redo };
