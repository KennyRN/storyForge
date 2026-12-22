import { FileConflictError, NameProblemError, type PaletteFile, type ThemeLibrary } from "../../app/themeLibrary";
import { actionIcon } from "../kit/actionIcons";
import { addChapterIcon } from "../kit/statsIcons";
import { BUILTIN_PALETTE, BUILTIN_PALETTE_NAME, naturalCompare, paletteProblems, parseHexDigits, type Palette } from "../../core/palette";
import { button } from "../kit/button";
import { openDialog } from "../kit/dialog";
import { el } from "../kit/dom";
import { SQUARE_ROUNDED_PATH } from "../kit/squareRounded";
import { attachTooltip } from "../kit/tooltip";

/**
 * The palette maker (Brief 26, decisions 196 to 198): one component, mounted in the theme mode (in place of the controls card) and as a page in
 * Settings. It lists the project's palettes and the built-in one; makes, renames, duplicates and deletes them; edits rows of hex, name and
 * description. A palette can't be saved while a row is bad, and says which. A palette file holding more than the maker understands, and the
 * built-in, are read-only here, with Duplicate making a clean copy. Writes go through `ThemeLibrary` (compare-then-write, exclusive create, recovery
 * copy then `.trash/` for a delete).
 */
export interface PaletteMakerOptions {
	lib: () => ThemeLibrary | null;
	notify(n: { kind: "error" | "warning" | "information" | "success"; text: string; key?: string; ms?: number }): void;
	/** Why nothing may be written (a read-only project), or null. */
	writeBlocked(): string | null;
	/** The theme mode: the palette the specimen follows while it is edited (the valid rows as typed), and null when the maker closes. */
	onLive?(palette: Palette | null): void;
	/** A palette was changed on disk by this maker (saved, renamed, deleted): the theme mode re-reads what it links to. */
	onFilesChanged?(): void;
	/** The palette to show first. */
	initial?: string;
	/** Closing the maker (the theme mode's Close, or Done). Called after unsaved rows have been dealt with. */
	onClose?(): void;
}
export interface PaletteMaker {
	element: HTMLElement;
	dirty(): boolean;
	/** Leaves, asking Save, Discard or Keep editing first when rows are unsaved. */
	requestClose(then: () => void): void;
	/** The library changed (outside edit, our own write): redraw what isn't being typed. */
	refresh(): void;
	dispose(): void;
}

interface Row {
	hex: string;
	name: string;
	description: string;
}

const chipOf = (hex: string): SVGElement => {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("aria-hidden", "true");
	svg.classList.add("sf-tm-swatch");
	const path = document.createElementNS(ns, "path");
	path.setAttribute("d", SQUARE_ROUNDED_PATH);
	svg.append(path);
	(path as unknown as SVGElement).style.fill = parseHexDigits(hex) ? `#${parseHexDigits(hex)}` : "transparent";
	return svg;
};
const paintChip = (svg: Element, hex: string): void => void ((svg.firstElementChild as SVGElement).style.fill = parseHexDigits(hex) ? `#${parseHexDigits(hex)}` : "transparent");

const toRows = (p: Palette): Row[] => p.colours.map((c) => ({ hex: c.hex, name: c.name, description: c.description }));
const themePaletteName = (text: string): string => /^palette:\s*(.+?)\s*$/m.exec(/^---\n([\s\S]*?)\n---/.exec(text.replace(/\r\n?/g, "\n"))?.[1] ?? "")?.[1]?.replace(/^["']|["']$/g, "") ?? "";

export function mountPaletteMaker(opts: PaletteMakerOptions): PaletteMaker {
	const root = el("div", { class: "sf-pm", attrs: { role: "region", "aria-label": "Palette maker" } });
	let selected: { kind: "builtin" } | { kind: "file"; path: string } = { kind: "builtin" };
	let rows: Row[] = [];
	let baseline = "";
	let disposed = false;

	const lib = (): ThemeLibrary | null => opts.lib();
	const files = (): PaletteFile[] => lib()?.palettes ?? [];
	const currentFile = (): PaletteFile | null => (selected.kind === "file" ? (files().find((f) => f.path === (selected as { path: string }).path) ?? null) : null);
	const key = (r: Row[]): string => JSON.stringify(r.map((x) => [x.hex.toLowerCase().replace(/^#/, ""), x.name, x.description]));
	const readOnlyWhy = (): string | null => {
		if (selected.kind === "builtin") return `${BUILTIN_PALETTE_NAME} is built in and can’t be edited. Duplicate it to make your own.`;
		const f = currentFile();
		if (f?.extras) return "This palette file holds more than storyForge understands (extra columns or text outside the table), so it is read-only here and is never overwritten. Duplicate it to make a clean copy.";
		const blocked = opts.writeBlocked();
		return blocked ? `This project can’t be changed (${blocked}).` : null;
	};
	const draft = (): Palette => {
		const seen = new Set<string>();
		const colours = rows
			.map((r) => ({ hex: parseHexDigits(r.hex) ?? "", name: r.name.trim(), description: r.description }))
			.filter((r) => r.hex && r.name && !seen.has(r.name.toLowerCase()) && !!seen.add(r.name.toLowerCase()))
			.sort((a, b) => naturalCompare(a.name, b.name));
		return { name: selected.kind === "builtin" ? BUILTIN_PALETTE_NAME : (currentFile()?.palette.name ?? ""), colours };
	};
	const problems = (): string[] => paletteProblems(rows);
	const dirty = (): boolean => selected.kind === "file" && key(rows) !== baseline;

	// ---- the top row: the palette selector, Save and Close; then New, Rename, Duplicate and Delete
	const selector = el("select", { class: "sf-field sf-tm-name", attrs: { "aria-label": "palette" } });
	const save = button({ iconElement: actionIcon("check"), name: "Save", tooltip: "Save this palette", onClick: () => void doSave() });
	const close = button({ iconElement: actionIcon("x"), name: "Close", tooltip: "Close the palette maker", onClick: () => requestClose(() => opts.onClose?.()) });
	const top = el("div", { class: "sf-tm-top sf-pm-top" }, selector, close); // the palette's name with Close beside it
	const bNew = button({ iconElement: actionIcon("plus"), name: "New", tooltip: "Make a new, empty palette", onClick: () => askName("New palette", "", "Make", (name) => makeNew(name)) });
	const bRename = button({ iconElement: actionIcon("pencil"), name: "Rename", tooltip: "Rename this palette", onClick: () => { const f = currentFile(); if (f) askName("Rename palette", f.palette.name, "Rename", (name) => doRename(name)); } });
	const bDup = button({ iconElement: actionIcon("duplicate"), name: "Duplicate", tooltip: "Make a copy you can edit", onClick: () => askName("Duplicate palette", `${selected.kind === "builtin" ? BUILTIN_PALETTE_NAME : currentFile()?.palette.name ?? ""} copy`, "Duplicate", (name) => doDuplicate(name)) });
	const bDel = button({ iconElement: actionIcon("trash"), name: "Delete", tooltip: "Delete this palette (a copy is kept in the backup folder)", onClick: () => askDelete() });
	const actionsRow = el("div", { class: "sf-tm-top sf-pm-actions" }, save, bNew, bRename, bDup, bDel);
	const note = el("p", { class: "sf-muted sf-pm-note" });
	const list = el("div", { class: "sf-pm-rows sf-scroll" });
	const problemsEl = el("p", { class: "sf-pm-problems", attrs: { role: "status" } });
	const add = button({ iconElement: addChapterIcon(), name: "Add colour", tooltip: "Add a colour to this palette", onClick: () => { rows.push({ hex: "", name: "", description: "" }); drawRows(true); changed(); } });
	root.append(top, actionsRow, note, list, add, problemsEl);

	const fillSelector = (): void => {
		const opt = (value: string, text: string): HTMLOptionElement => el("option", { text, attrs: { value } });
		selector.replaceChildren(
			el("optgroup", { attrs: { label: "Built in" } }, opt("builtin", BUILTIN_PALETTE_NAME)),
			...(files().length ? [el("optgroup", { attrs: { label: "This project" } }, ...files().map((f) => opt(f.path, f.palette.name)))] : []),
		);
		selector.value = selected.kind === "builtin" ? "builtin" : (selected as { path: string }).path;
	};
	selector.addEventListener("change", () => {
		const want = selector.value;
		selector.value = selected.kind === "builtin" ? "builtin" : (selected as { path: string }).path;
		requestClose(() => select(want === "builtin" ? { kind: "builtin" } : { kind: "file", path: want }), true);
	});

	const select = (to: typeof selected): void => {
		selected = to;
		const f = currentFile();
		rows = toRows(selected.kind === "builtin" ? BUILTIN_PALETTE : (f?.palette ?? { name: "", colours: [] }));
		baseline = key(rows);
		redraw();
	};

	function changed(): void {
		refreshState();
		opts.onLive?.(draft());
	}
	function refreshState(): void {
		const why = readOnlyWhy();
		const bad = problems();
		note.textContent = why ?? "";
		note.hidden = !why;
		const f = currentFile();
		const editable = !why;
		save.disabled = !editable || !dirty() || bad.length > 0;
		attachTooltip(save, bad.length && editable ? `Can’t save yet: ${bad[0]}` : "Save this palette");
		bRename.disabled = !f || !!why;
		bDel.disabled = !f || !!opts.writeBlocked();
		bNew.disabled = !!opts.writeBlocked();
		bDup.disabled = !!opts.writeBlocked();
		add.disabled = !editable;
		problemsEl.textContent = editable && bad.length ? `Can’t save yet: ${bad.join("; ")}.` : "";
		problemsEl.hidden = !(editable && bad.length);
	}

	function drawRows(focusLast = false): void {
		const editable = !readOnlyWhy();
		const dupes = new Set<string>();
		const seen = new Set<string>();
		for (const r of rows) {
			const k = r.name.trim().toLowerCase();
			if (k && seen.has(k)) dupes.add(k);
			seen.add(k);
		}
		list.replaceChildren(
			...rows.map((r, i) => {
				const swatch = chipOf(r.hex);
				const hex = el("input", { class: "sf-field sf-tm-hex", attrs: { type: "text", "aria-label": `colour ${i + 1} hex`, spellcheck: "false", maxlength: "7", ...(editable ? {} : { readonly: "" }) } });
				const name = el("input", { class: "sf-field sf-pm-name", attrs: { type: "text", "aria-label": `colour ${i + 1} name`, spellcheck: "false", ...(editable ? {} : { readonly: "" }) } });
				const desc = el("input", { class: "sf-field sf-pm-desc", attrs: { type: "text", "aria-label": `colour ${i + 1} description`, placeholder: "description", spellcheck: "false", ...(editable ? {} : { readonly: "" }) } });
				hex.value = r.hex;
				name.value = r.name;
				desc.value = r.description;
				const flag = (): void => {
					if (r.hex && !parseHexDigits(r.hex)) hex.setAttribute("aria-invalid", "true");
					else hex.removeAttribute("aria-invalid");
					const k = r.name.trim().toLowerCase();
					if (k && rows.filter((x) => x.name.trim().toLowerCase() === k).length > 1) name.setAttribute("aria-invalid", "true");
					else name.removeAttribute("aria-invalid");
				};
				flag();
				hex.addEventListener("input", () => { r.hex = hex.value; paintChip(swatch, hex.value); flag(); changed(); });
				name.addEventListener("input", () => { r.name = name.value; for (const el2 of Array.from(list.querySelectorAll<HTMLInputElement>(".sf-pm-name"))) el2.removeAttribute("aria-invalid"); rows.forEach((x, j) => { const k = x.name.trim().toLowerCase(); if (k && rows.filter((y) => y.name.trim().toLowerCase() === k).length > 1) list.querySelectorAll<HTMLInputElement>(".sf-pm-name")[j]?.setAttribute("aria-invalid", "true"); }); changed(); });
				name.addEventListener("change", () => {
					// Only redraw when the natural order actually changes, so tabbing on to the next box keeps its focus.
					const before = rows.slice();
					rows.sort((a, b) => naturalCompare(a.name || "\uffff", b.name || "\uffff"));
					if (rows.some((x, j) => x !== before[j])) drawRows();
				});
				desc.addEventListener("input", () => { r.description = desc.value; changed(); });
				const del = button({ label: "✕", kind: "quiet", tooltip: "Delete this colour", onClick: () => { rows.splice(i, 1); drawRows(); changed(); } });
				del.setAttribute("aria-label", `Delete colour ${i + 1}`);
				del.disabled = !editable;
				return el("div", { class: "sf-pm-row" }, el("div", { class: "sf-pm-line" }, swatch, hex, del), name, desc);
			}),
		);
		if (focusLast) list.querySelectorAll<HTMLInputElement>(".sf-tm-hex")[rows.length - 1]?.focus();
	}
	function redraw(): void {
		fillSelector();
		drawRows();
		refreshState();
		opts.onLive?.(draft());
	}

	// ---- actions
	const fail = (e: unknown, what: string): void => {
		const text = e instanceof FileConflictError ? `Could not ${what}: the palette changed outside storyForge, so nothing was written. Reload it and try again.` : e instanceof NameProblemError ? `Could not ${what}: ${e.message}.` : `Could not ${what}: ${(e as Error)?.message ?? String(e)}`;
		opts.notify({ kind: "error", text, key: "palette-write" });
	};
	async function doSave(): Promise<boolean> {
		const f = currentFile();
		const l = lib();
		if (!f || !l || readOnlyWhy() || problems().length) return false;
		try {
			await l.savePalette(f, draft());
			const again = l.palettes.find((p) => p.path === f.path);
			rows = toRows(again?.palette ?? draft());
			baseline = key(rows);
			redraw();
			opts.onFilesChanged?.();
			opts.notify({ kind: "success", text: `Saved the palette “${f.palette.name}”.`, key: "palette-write", ms: 3000 });
			return true;
		} catch (e) {
			fail(e, "save the palette");
			return false;
		}
	}
	async function makeNew(name: string): Promise<void> {
		const l = lib();
		if (!l) return;
		const path = await l.createPalette({ name: name.trim(), colours: [] });
		select({ kind: "file", path });
		opts.onFilesChanged?.();
	}
	async function doDuplicate(name: string): Promise<void> {
		const l = lib();
		if (!l) return;
		const clean: Palette = { name: name.trim(), colours: draft().colours };
		const path = await l.createPalette(clean);
		select({ kind: "file", path });
		opts.onFilesChanged?.();
	}
	async function doRename(name: string): Promise<void> {
		const l = lib();
		const f = currentFile();
		if (!l || !f) return;
		const path = await l.renamePalette(f, name.trim());
		select({ kind: "file", path });
		opts.onFilesChanged?.();
	}
	/** A small dialog asking for a name; the dialog stays open, with the reason, when the name can't be used. */
	function askName(title: string, start: string, verb: string, run: (name: string) => Promise<void>): void {
		const input = el("input", { class: "sf-field", attrs: { type: "text", "aria-label": "palette name", spellcheck: "false" } });
		input.value = start;
		const msg = el("p", { class: "sf-pm-problems", attrs: { role: "status" } });
		const dialog = openDialog({
			title,
			key: "palette-name",
			body: el("div", { class: "sf-pm-ask" }, el("label", { class: "sf-setting-row" }, el("span", { class: "sf-setting-label", text: "name" }), input), msg),
			focus: () => input,
			buttons: [
				{ label: "Cancel", kind: "quiet" },
				{
					label: verb,
					kind: "primary",
					onClick: async () => {
						if (!input.value.trim()) return void (msg.textContent = "A palette needs a name."), false;
						try {
							await run(input.value);
						} catch (e) {
							msg.textContent = e instanceof NameProblemError ? `${e.message}.` : `${(e as Error)?.message ?? e}`;
							return false;
						}
						return true;
					},
				},
			],
		});
		void dialog;
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") (document.querySelector(".sf-dialog .sf-button--primary") as HTMLElement | null)?.click();
		});
	}
	function askDelete(): void {
		const f = currentFile();
		const l = lib();
		if (!f || !l) return;
		const users = l.themes.filter((t) => themePaletteName(t.text).toLowerCase() === f.palette.name.toLowerCase()).map((t) => t.name);
		openDialog({
			title: `Delete “${f.palette.name}”?`,
			key: "palette-delete",
			body: el("div", {}, el("p", { text: "The palette goes to the project’s backup folder and out of the project; nothing is lost for good." }), ...(users.length ? [el("p", { text: `${users.length === 1 ? "The theme" : "The themes"} ${users.map((n) => `“${n}”`).join(", ")} use${users.length === 1 ? "s" : ""} it. ${users.length === 1 ? "It keeps" : "They keep"} the colours stored beside the palette names, and ${users.length === 1 ? "its" : "their"} links show as gone.` })] : [])),
			buttons: [
				{ label: "Keep it", kind: "primary" },
				{
					label: "Delete",
					onClick: async () => {
						try {
							await l.deletePalette(f);
							select({ kind: "builtin" });
							opts.onFilesChanged?.();
						} catch (e) {
							fail(e, "delete the palette");
						}
					},
				},
			],
		});
	}

	function requestClose(then: () => void, selecting = false): void {
		if (!dirty()) return then();
		openDialog({
			title: selecting ? "Save this palette before changing?" : "Save this palette?",
			key: "palette-unsaved",
			body: el("p", { text: `Your changes to “${currentFile()?.palette.name ?? ""}” haven’t been saved.` }),
			buttons: [
				{ label: "Keep editing", kind: "primary" },
				{ label: "Discard", onClick: () => { rows = toRows(currentFile()?.palette ?? { name: "", colours: [] }); baseline = key(rows); then(); } },
				{ label: "Save", onClick: async () => { if (await doSave()) then(); else return false; } },
			],
		});
	}

	const api: PaletteMaker = {
		element: root,
		dirty,
		requestClose: (then) => requestClose(then),
		refresh: () => {
			if (disposed) return;
			// A file changed outside: redraw the selector, and the rows too unless they are being edited here.
			const f = currentFile();
			if (selected.kind === "file" && !f) return select({ kind: "builtin" }); // the file went
			if (f && !dirty()) {
				rows = toRows(f.palette);
				baseline = key(rows);
				drawRows();
			}
			fillSelector();
			refreshState();
			opts.onLive?.(draft());
		},
		dispose: () => {
			disposed = true;
			opts.onLive?.(null);
			root.remove();
		},
	};
	const first = opts.initial ? files().find((f) => f.palette.name.toLowerCase() === opts.initial!.toLowerCase()) : null;
	select(first ? { kind: "file", path: first.path } : { kind: "builtin" });
	return api;
}
