import { syntaxTree } from "@codemirror/language";
import { primaryModifier } from "./platform";
import { Facet, Prec, StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, keymap, showTooltip, tooltips, type Tooltip, type ViewUpdate } from "@codemirror/view";
import { bareTarget } from "./dressingPlan";
import type { EditorImages } from "./images";
import { placeInTable } from "./tables";
import { headingAt, linkTarget } from "./markdownTree";
import { touchesProtected } from "./typing/protectedText";
import { protectedAt } from "./protection";

/** How a link is drawn: live (⌘-click or ⌘-Return opens it) or muted, with a tooltip and any attributes the app wants on it. */
export interface LinkLook {
	kind: "live" | "muted";
	title?: string;
	attrs?: Record<string, string>;
}

export interface LinkSuggestion {
	label: string;
	/** What is said beside the label (`alias: Sammy`). */
	hint: string;
	/** The complete markdown put in place of `[[` and what was typed after it. */
	insert: string;
}

/**
 * Links in an editor (Brief 20, decisions 151 and 157): typing `[[` offers the app's suggestions; choosing one writes a complete GFM
 * link; ⌘-click, or ⌘-Return with the caret in a link, asks the app to open it. A plain click only places the caret. What can be
 * linked to, what a target means and what opening does are the app's (storyForge's rules are in `src/ui/editor/codexLinks.ts`).
 */
export interface EditorLinks {
	/** The accessible name of the suggestions list. */
	listLabel: string;
	/** The suggestions for what was typed after `[[`, best first. */
	suggest(query: string): readonly LinkSuggestion[];
	/** How a link with this target (as written in the text) is drawn. Left out, every link is drawn plainly as a link. */
	look?(target: string): LinkLook;
	/** Where pictures come from. Left out, a picture stays as its text. */
	images?: EditorImages;
	/** Opens a link's target, as written in the text, or does nothing if it can't be opened. */
	open(target: string): void;
}

export const linksFacet = Facet.define<EditorLinks, EditorLinks | null>({ combine: (v) => v[0] ?? null });

const heading = (state: EditorState, target: string): number | null => headingAt(syntaxTree(state), (a, b) => state.sliceDoc(a, b), target);

/** Goes to the heading, or asks the app to open the target. */
function follow(view: EditorView, links: EditorLinks, target: string): void {
	if (!links.look || !target.startsWith("#") || target.length < 2) return links.open(target);
	const at = heading(view.state, target);
	if (at !== null) view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: "start", yMargin: 24 }) });
}

/** How a link is drawn in this editor, or undefined when the app has no say (it is then just drawn as a link). */
export const classifierOf = (state: EditorState): ((target: string) => LinkLook) | undefined => {
	const links = state.facet(linksFacet);
	if (!links?.look) return undefined;
	// A heading of the same document is the editor's own business; everything else is the app's.
	return (target) => (target.startsWith("#") && target.length > 1 ? (heading(state, target) === null ? { kind: "muted", title: "no such heading" } : { kind: "live" }) : links.look!(target));
};

interface Popup {
	/** Offset of the first `[` of `[[`. */
	start: number;
	head: number;
	suggestions: readonly LinkSuggestion[];
	selected: number;
}

const move = StateEffect.define<1 | -1>();
const dismiss = StateEffect.define<null>();
let counter = 0;

const QUERY = /\[\[([^\[\]\n]{0,60})$/;

/** The link at the caret (the Link node holding `pos`), with its target text, if there is one. */
export function linkAt(state: EditorState, pos: number): { target: string; from: number; to: number } | null {
	for (let n: import("@lezer/common").SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent) {
		if (n.name === "Link") {
			const target = linkTarget(n, syntaxTree(state), (a, b) => state.sliceDoc(a, b));
			return target === null ? null : { target, from: n.from, to: n.to };
		}
		// An address written out is a link only where the app can open it.
		if ((n.name === "URL" && n.parent?.name !== "Link" && n.parent?.name !== "Image" && n.parent?.name !== "Autolink" && n.parent?.name !== "LinkReference") || n.name === "Autolink") {
			const target = bareTarget(state.sliceDoc(n.from, n.to));
			return classifierOf(state)?.(target).kind === "live" ? { target, from: n.from, to: n.to } : null;
		}
		if (n.name === "Image") return null;
	}
	return null;
}

export interface EditorLinkHooks {
	/** Puts `insert` in place of `[from, to)` as the aid's own history step (the typing aids' route). */
	apply: (view: EditorView, replacement: { from: number; to: number; insert: string }) => void;
	/** The typed-run field of the aids: the `[[` must have been typed right now. */
	run: StateField<number | null>;
	field?: boolean;
}

/** The whole extension for an editor with links: the facet, the popup, ⌘-click and ⌘-Return. */
export function editorLinks(links: EditorLinks, hooks: EditorLinkHooks | null): Extension {
	const idBase = `sf-link-${++counter}`;
	const listId = `${idBase}-list`;

	const selection = StateField.define<number>({
		create: () => 0,
		update(value, tr) {
			if (tr.docChanged) return 0;
			for (const e of tr.effects) if (e.is(move)) return value + e.value;
			return value;
		},
	});
	const dismissed = StateField.define<number | null>({
		create: () => null,
		update(value, tr) {
			let next = value === null ? null : tr.changes.mapPos(value, -1);
			if (next !== null && tr.docChanged && tr.newDoc.sliceString(next, next + 2) !== "[[") next = null;
			for (const e of tr.effects) if (e.is(dismiss)) next = triggerOf(tr.startState)?.start ?? next;
			return next;
		},
	});

	function triggerOf(state: EditorState): { start: number; head: number; query: string } | null {
		if (!hooks) return null;
		const sel = state.selection.main;
		if (!sel.empty || state.selection.ranges.length !== 1 || state.readOnly) return null;
		const line = state.doc.lineAt(sel.head);
		const m = QUERY.exec(state.sliceDoc(line.from, sel.head));
		if (!m) return null;
		const start = line.from + m.index;
		const runStart = state.field(hooks.run);
		if (runStart === null || start < runStart) return null; // only text typed right now
		const protect = protectedAt(state, sel.head);
		if (!protect || touchesProtected(protect, start)) return null; // no parse yet, or inside code or a comment
		return { start, head: sel.head, query: m[1] };
	}

	function popupFor(state: EditorState): Popup | null {
		const t = triggerOf(state);
		if (!t || state.field(dismissed) === t.start) return null;
		const suggestions = links.suggest(t.query);
		if (suggestions.length === 0) return null;
		const n = suggestions.length;
		return { start: t.start, head: t.head, suggestions, selected: ((state.field(selection) % n) + n) % n };
	}

	const accept = (view: EditorView, index?: number): boolean => {
		const p = popupFor(view.state);
		if (!p || !hooks) return false;
		const s = p.suggestions[index ?? p.selected];
		if (!s) return false;
		hooks.apply(view, { from: p.start, to: p.head, insert: s.insert });
		return true;
	};

	const tooltip = (state: EditorState): Tooltip | null => {
		const p = popupFor(state);
		if (!p) return null;
		return {
			pos: p.start,
			above: false,
			strictSide: !hooks?.field,
			create: (view) => {
				const dom = document.createElement("div");
				dom.className = "sf-shortcode-popup sf-link-popup";
				dom.id = listId;
				dom.setAttribute("role", "listbox");
				dom.setAttribute("aria-label", links.listLabel);
				p.suggestions.forEach((s, i) => {
					const option = document.createElement("div");
					option.id = `${idBase}-${i}`;
					option.className = `sf-shortcode-option${i === p.selected ? " is-selected" : ""}`;
					option.setAttribute("role", "option");
					option.setAttribute("aria-selected", String(i === p.selected));
					const label = document.createElement("span");
					label.className = "sf-shortcode-label";
					label.textContent = s.label;
					option.append(label);
					const hint = document.createElement("span");
					hint.className = "sf-shortcode-text";
					hint.textContent = s.hint;
					option.append(hint);
					option.addEventListener("mousedown", (e) => e.preventDefault());
					option.addEventListener("click", () => accept(view, i));
					dom.append(option);
				});
				return { dom };
			},
		};
	};

	const leaving = ViewPlugin.fromClass(
		class {
			update(u: ViewUpdate): void {
				if (!u.focusChanged || u.view.hasFocus || !popupFor(u.state)) return;
				const view = u.view;
				queueMicrotask(() => {
					try {
						if (view.dom.isConnected && !view.hasFocus) view.dispatch({ effects: dismiss.of(null) });
					} catch {
						/* redrawn or destroyed first */
					}
				});
			}
		},
	);

	/** ⌘-click asks the app to open a link; a plain click is left to the editor, so a link's text can still be edited. */
	const click = EditorView.domEventHandlers({
		mousedown(event, view) {
			if (!primaryModifier(event)) return false;
			const cell = placeInTable(view, event.target);
			const pos = cell === null ? view.posAtCoords({ x: event.clientX, y: event.clientY }) : cell + 1;
			if (pos === null) return false;
			const link = linkAt(view.state, pos);
			if (!link) return false;
			event.preventDefault();
			follow(view, links, link.target);
			return true;
		},
	});

	/** ⌘-Return on a link asks the app to open it; anywhere else it keeps its own meaning (a blank line). */
	const openAtCaret = (view: EditorView): boolean => {
		const sel = view.state.selection.main;
		const link = linkAt(view.state, sel.head);
		if (!link) return false;
		follow(view, links, link.target);
		return true;
	};

	return [
		linksFacet.of(links),
		click,
		Prec.highest(keymap.of([{ key: "Mod-Enter", run: openAtCaret }])),
		...(hooks
			? [
					...(hooks.field ? [tooltips({ parent: document.body, position: "fixed" }), leaving] : []),
					selection,
					dismissed,
					showTooltip.compute([selection, dismissed, hooks.run, "doc", "selection"], tooltip),
					EditorView.contentAttributes.compute([selection, dismissed, hooks.run, "doc", "selection"], (state): Record<string, string> => {
						const p = popupFor(state);
						return p ? { "aria-autocomplete": "list", "aria-haspopup": "listbox", "aria-expanded": "true", "aria-controls": listId, "aria-activedescendant": `${idBase}-${p.selected}` } : {};
					}),
					Prec.highest(
						keymap.of([
							{ key: "Tab", run: (view) => accept(view) },
							{ key: "Escape", run: (view) => (popupFor(view.state) ? (view.dispatch({ effects: dismiss.of(null) }), true) : false) },
							{ key: "ArrowDown", run: (view) => (popupFor(view.state) ? (view.dispatch({ effects: move.of(1) }), true) : false) },
							{ key: "ArrowUp", run: (view) => (popupFor(view.state) ? (view.dispatch({ effects: move.of(-1) }), true) : false) },
						]),
					),
				]
			: []),
	];
}
