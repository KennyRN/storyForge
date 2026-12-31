import { debounce } from "../../core/debounce";
import { EDITING_CHECKS, runEditingChecks, type EditingCheckId, type EditingFind, type EditingFinds } from "../../core/editingChecks";
import { el, fill } from "../kit/dom";
import type { AppModel } from "../model";
import { SIDES } from "../sides";

/** The most finds listed for one tool; all of them are still counted, and marked in the text. */
const MOST_LISTED = 200;
const WAIT_MS = 300;

/**
 * The editing side's tools, at the top of the context panel (decision 181): one row for each check with its count. Opening one lists its finds and
 * marks them in the chapter; choosing a find goes to it there. One tool is open at a time.
 *
 * **The tools only read.** They follow the chapter's text through `EditorHost.watchText`, as the read-only chapter text does, and never reach the
 * prose writer, a session or the disk (an architecture test). Changing the words is the author's own typing in the chapter.
 */
export function mountEditingTools(host: HTMLElement, model: AppModel, opts: { /** The tool that starts open (the theme mode, so its underlines are there to be seen). */ open?: EditingCheckId } = {}): () => void {
	let open: EditingCheckId | null = opts.open ?? null;
	let path: string | null = null;
	let text: string | null = null;
	let finds: EditingFinds | null = null;
	let stopWatching: (() => void) | null = null;

	const rows = EDITING_CHECKS.map((check) => {
		const id = `sf-editing-${check.id}`;
		const count = el("span", { class: "sf-editing-count" });
		const button = el("button", { class: "sf-editing-tool", attrs: { type: "button", "aria-expanded": "false", "aria-controls": id }, on: { click: () => toggle(check.id) } }, el("span", { class: "sf-editing-name", text: check.label }), count);
		const body = el("div", { class: "sf-editing-body", attrs: { id, role: "region", "aria-label": check.label } });
		body.hidden = true;
		return { check, button, count, body };
	});
	const nothing = el("p", { class: "sf-editing-hint", text: "Open a chapter to edit it." });
	const card = el("div", { class: "sf-editing-card" }, nothing, ...rows.flatMap((r) => [r.button, r.body]));
	fill(host, card);

	const toggle = (id: EditingCheckId): void => {
		open = open === id ? null : id;
		checkSoon.cancel();
		check(); // against the text as it is now, not as it was a moment ago
	};

	const findRow = (find: EditingFind): HTMLElement => {
		const before = text!.slice(Math.max(0, find.from - 24), find.from).replace(/^[\s\S]*\n/, "");
		const after = text!.slice(find.to, find.to + 60).replace(/\n[\s\S]*$/, "");
		const cut = before.length === 24 ? before.replace(/^\S*\s/, "…") : before;
		const parts = find.words === undefined ? [cut, el("strong", { text: text!.slice(find.from, find.to) }), after] : [text!.slice(find.from, find.from + 120)];
		return el(
			"button",
			{ class: "sf-editing-find", attrs: { type: "button" }, on: { click: () => path && model.editors?.goTo(path, find) } },
			el("span", { class: "sf-editing-snippet" }, ...parts),
			find.words === undefined ? null : el("span", { class: "sf-editing-count", text: `${find.words} words` }),
		);
	};

	const draw = (): void => {
		const scrolled = card.scrollTop;
		nothing.hidden = finds !== null;
		for (const r of rows) {
			const found = finds?.[r.check.id] ?? [];
			const isOpen = finds !== null && open === r.check.id;
			r.button.hidden = finds === null;
			r.count.textContent = String(found.length);
			r.button.setAttribute("aria-expanded", String(isOpen));
			r.button.classList.toggle("is-active", isOpen);
			r.body.hidden = !isOpen;
			if (!isOpen) fill(r.body);
			else {
				const more = found.length - MOST_LISTED;
				fill(
					r.body,
					el("p", { class: "sf-editing-hint", text: r.check.hint }),
					...found.slice(0, MOST_LISTED).map(findRow),
					found.length === 0 ? el("p", { class: "sf-editing-hint", text: "None in this chapter." }) : null,
					more > 0 ? el("p", { class: "sf-editing-hint", text: `And ${more} more, marked in the chapter.` }) : null,
				);
			}
		}
		card.scrollTop = scrolled;
		if (path) model.editors?.markText(path, open && finds ? finds[open] : []);
	};

	const check = (): void => {
		text = path ? (model.editors?.liveText(path) ?? null) : null;
		finds = text === null ? null : runEditingChecks(text, model.knownNames());
		draw();
	};
	const checkSoon = debounce(check, WAIT_MS);

	const leave = (): void => {
		checkSoon.cancel();
		stopWatching?.();
		stopWatching = null;
		if (path) model.editors?.markText(path, []);
		path = null;
	};

	/** Follows the chapter that is open while the editing side is showing, and nothing otherwise. */
	const follow = (): void => {
		const showing = SIDES[model.nav.face].tools;
		host.hidden = !showing;
		const now = showing && model.running ? model.currentChapterPath() : null;
		if (now === path) return;
		leave();
		path = now;
		if (now === null) return check();
		stopWatching = model.editors!.watchText(now, {
			reset: check,
			update: (changes) => {
				// Until the next check, each find keeps to its own words, so choosing one straight after typing still goes to the right place.
				for (const f of open && finds ? finds[open] : []) {
					f.from = changes.mapPos(f.from, 1);
					f.to = Math.max(f.from, changes.mapPos(f.to, -1));
				}
				checkSoon();
			},
		});
	};
	draw();
	follow();
	const offs = [model.subscribe(["nav", "face", "project"], follow), model.subscribe(["codex", "settings"], () => path && checkSoon())];
	return () => {
		offs.forEach((off) => off());
		leave();
	};
}
