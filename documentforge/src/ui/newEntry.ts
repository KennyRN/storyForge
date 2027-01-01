import { foldKey, joinPath, parentOf } from "../../../shared/pathRules";
import { el } from "../../../shared/kit/dom";
import type { FolderEntry } from "../folderBackend";
import { checkFolderGuard } from "../folderGuard";
import { icon } from "./icons";

export type NewKind = "file" | "folder";

/** What no file name can hold on a Mac or on Windows, so that a notebook can move between them. */
const UNSAFE = /[/\\?%*:|"<>\u0000-\u001f]/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Where the thing would be: a page is a `.md` document, whether or not that was typed. */
export const newPath = (kind: NewKind, parent: string, typed: string): string => joinPath(parent, kind === "file" ? `${typed.trim().replace(/\.md$/i, "")}.md` : typed.trim());

/** What is wrong with a typed name, in words, or null. */
export function newNameProblem(kind: NewKind, parent: string, typed: string, entries: readonly FolderEntry[]): string | null {
	const what = kind === "file" ? "page" : "folder";
	const name = kind === "file" ? typed.trim().replace(/\.md$/i, "") : typed.trim();
	if (!name) return "Type a name.";
	if (UNSAFE.test(name)) return `A ${what}'s name can't contain / \\ ? % * : | " < or >.`;
	if (/^\.|[. ]$/.test(name)) return `A ${what}'s name can't start or end with a dot.`;
	if (RESERVED.test(name)) return "Windows keeps that name for itself. Choose another.";
	const path = newPath(kind, parent, typed);
	if (entries.some((e) => parentOf(e.path) === parent && foldKey(e.path) === foldKey(path))) return `There is already a ${what} called “${name}” here.`;
	return checkFolderGuard({ op: kind === "file" ? "new-document" : "new-folder", path }) === null ? null : "That name is kept for the app's own files. Choose another.";
}

/**
 * The box a new page or folder is named in, in its place in the list, as in storyForge's Codex. Return makes it, and so does leaving the box
 * with a good name; Escape, or leaving it empty, makes nothing. Nothing is on disk until then.
 */
export function newEntryRow(kind: NewKind, problemWith: (typed: string) => string | null, done: (name: string | null) => void): { element: HTMLElement; input: HTMLInputElement; /** The row is being drawn again: the box losing the focus then means nothing. */ redraw(draw: () => void): void } {
	const what = kind === "file" ? "page" : "folder";
	const input = el("input", { class: "df-field", attrs: { type: "text", "aria-label": `Name of the new ${what}`, placeholder: `New ${what}`, spellcheck: "false" } });
	const problem = el("div", { class: "df-new-problem", attrs: { role: "alert" } });
	const element = el("div", { class: "df-new" }, el("div", { class: "df-new-field" }, input, problem), kind === "folder" ? icon("folder-filled") : null);
	let settled = false;
	let redrawing = false;
	const settle = (name: string | null): void => {
		if (settled) return;
		settled = true;
		done(name);
	};
	const check = (evenEmpty: boolean): boolean => {
		const p = input.value.trim() || evenEmpty ? problemWith(input.value) : null;
		problem.textContent = p ?? "";
		input.toggleAttribute("aria-invalid", p !== null);
		return p === null;
	};
	input.addEventListener("input", () => check(false));
	input.addEventListener("keydown", (e) => {
		e.stopPropagation(); // the list's own keys
		if (e.key !== "Enter" && e.key !== "Escape") return;
		e.preventDefault();
		if (e.key === "Escape") settle(null);
		else if (check(true)) settle(input.value);
	});
	input.addEventListener("blur", () => {
		if (redrawing || !document.hasFocus()) return; // another window in front is not leaving the box
		settle(problemWith(input.value) === null ? input.value : null);
	});
	element.addEventListener("contextmenu", (e) => e.stopPropagation());
	return {
		element,
		input,
		redraw(draw) {
			const focused = document.activeElement === input;
			redrawing = true;
			draw();
			if (focused) input.focus({ preventScroll: true });
			redrawing = false;
		},
	};
}
