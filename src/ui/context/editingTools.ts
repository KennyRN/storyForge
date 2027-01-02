import { debounce } from "../../core/debounce";
import { EDITING_CHECKS, helperFinds, examineChapter, examineDepth, STYLE, STYLE_GROUPS, withDoubled, type ChapterScores, type EditingCheckId, type EditingFind, type EditingFinds, type HelperFinds, type Stretch } from "../../core/editingChecks";
import type { CheckReport } from "../../../shared/checking/report";
import type { NarrationTense } from "../../../shared/checking/tenses";
import { el, fill } from "../kit/dom";
import type { AppModel } from "../model";
import { mountChapterScores } from "./chapterScores";
import { mountDepthPanel } from "./depthPanel";
import { SIDES } from "../sides";

/** The most finds listed for one tool; all of them are still counted, and marked in the text. */
const MOST_LISTED = 200;
const WAIT_MS = 300;
const average = (all: readonly Stretch[]): number => Math.round(all.reduce((n, s) => n + s.words, 0) / all.length);
const longest = (all: readonly Stretch[]): Stretch => all.reduce((a, b) => (b.words > a.words ? b : a));

/**
 * The editing side's tools, at the top of the context panel (decision 181): one row for each check with its count. Opening one lists its finds and
 * marks them in the chapter; choosing a find goes to it there. One tool is open at a time. The matters of taste are kept together under Style,
 * which opens to a row for each, in groups. Sentences and Paragraphs give the chapter's average length and a row that goes to the longest; Depth
 * Check (docs/depth-check.md) is the last row.
 *
 * **The tools only read.** They follow the chapter's text through `EditorHost.watchText`, as the read-only chapter text does, and never reach the
 * prose writer, a session or the disk (an architecture test). Changing the words is the author's own typing in the chapter.
 *
 * Some checks come from the checking helper (docs/checker.md), which answers a moment later. Until it does, its last finds stay, each on its own
 * words; an answer about words that have changed since is dropped, as the next check is already on its way.
 */
export function mountEditingTools(host: HTMLElement, scoresHost: HTMLElement, model: AppModel): () => void {
	/** The open tool; "style" is Style with none of its checks open. */
	let open: EditingCheckId | typeof STYLE.id | null = null;
	let path: string | null = null;
	let text: string | null = null;
	let finds: EditingFinds | null = null;
	let scores: ChapterScores | null = null;
	/** The helper's last answer for this chapter, what it came to, and whether the last try failed. */
	let report: CheckReport | null = null;
	let reportText: string | null = null;
	let helped: { finds: HelperFinds; tense: NarrationTense | null } | null = null;
	let failed = false;
	let asking = false;
	let stopWatching: (() => void) | null = null;

	const makeRow = <C extends { id: EditingCheckId | typeof STYLE.id; label: string }>(check: C) => {
		const id = `sf-editing-${check.id}`;
		const count = el("span", { class: "sf-editing-count" });
		const button = el("button", { class: "sf-editing-tool", dataset: { editTool: check.id }, attrs: { type: "button", "aria-expanded": "false", "aria-controls": id }, on: { click: () => toggle(check.id) } }, el("span", { class: "sf-editing-name", text: check.label }), count);
		const body = el("div", { class: "sf-editing-body", dataset: { editTool: check.id }, attrs: { id, role: "region", "aria-label": check.label } });
		body.hidden = true;
		return { check, button, count, body };
	};
	const rows = EDITING_CHECKS.map(makeRow);
	const style = makeRow(STYLE);
	const goTo = (place: { from: number; to: number }): void => void (path && model.editors?.goTo(path, place));
	/** A group's average, for its name's line, and the row that goes to its longest. */
	const makeLengths = (of: "sentences" | "paragraphs", label: string) => {
		const mean = el("span", {});
		const words = el("span", { class: "sf-editing-count" });
		const button = el("button", { class: "sf-editing-tool", dataset: { editTool: STYLE.id }, attrs: { type: "button" }, on: { click: () => scores?.[of].length && goTo(longest(scores[of])) } }, el("span", { class: "sf-editing-name", text: label }), words);
		const draw = (): void => {
			const all = scores?.[of] ?? [];
			mean.textContent = all.length ? `average ${average(all)} words` : "";
			words.textContent = all.length ? String(longest(all).words) : "";
			button.hidden = all.length === 0;
		};
		return { mean, button, draw };
	};
	const lengths: Partial<Record<(typeof STYLE_GROUPS)[number]["id"], ReturnType<typeof makeLengths>>> = { sentences: makeLengths("sentences", "Show Longest Sentence"), paragraphs: makeLengths("paragraphs", "Show Longest Paragraph") };
	const depthHost = el("div", { class: "sf-editing-group sf-depth-group" });
	fill(style.body, el("p", { class: "sf-editing-hint", text: STYLE.hint }), ...STYLE_GROUPS.map((g) => el("div", { class: "sf-editing-group", attrs: { role: "group", "aria-label": g.label } }, el("p", { class: "sf-editing-hint sf-editing-group-name" }, el("span", { text: g.label }), lengths[g.id]?.mean ?? null), lengths[g.id]?.button ?? null, ...rows.filter((r) => r.check.style === g.id).flatMap((r) => [r.button, r.body]))), depthHost);
	const nothing = el("p", { class: "sf-editing-hint", text: "Open a chapter to edit it." });
	const card = el("div", { class: "sf-editing-card" }, nothing, ...[...rows.filter((r) => !r.check.style), style].flatMap((r) => [r.button, r.body]));
	fill(host, card);
	const drawScores = mountChapterScores(scoresHost);
	const depth = mountDepthPanel(depthHost, card, {
		examine: () => {
			const now = path ? (model.editors?.liveText(path) ?? null) : null;
			return now === null ? null : { text: now, report: examineDepth(now, model.peopleNames()) };
		},
		goTo,
		viewpoint: () => model.viewpointName(),
		onMarks: () => {
			// One thing is marked at a time: a list of Depth Check's puts the open check away, as a check does the list.
			if (depth.marks()) open = STYLE.id;
			draw();
		},
	});

	const isStyle = (id: typeof open): boolean => id === STYLE.id || rows.some((r) => r.check.id === id && r.check.style);
	const toggle = (id: EditingCheckId | typeof STYLE.id): void => {
		if (id === STYLE.id) open = isStyle(open) ? null : id;
		else if (open === id) open = isStyle(id) ? STYLE.id : null;
		else open = id;
		if (open !== STYLE.id) depth.closeList();
		checkSoon.cancel();
		check(); // against the text as it is now, not as it was a moment ago
	};

	/** A tool's finds now, or null when there is no answer for it (yet). */
	const findsOf = (id: EditingCheckId): EditingFind[] | null => {
		const all: Partial<Record<EditingCheckId, EditingFind[]>> = finds ? { ...finds, ...helped?.finds } : {};
		// Doubled words need no helper, so Grammar still has them when it can't be started.
		const found = id === "grammar" && finds ? (helped || failed ? withDoubled(helped?.finds.grammar ?? [], finds.doubled) : null) : all[id];
		return found?.filter((f) => f.to > f.from) ?? null;
	};
	const openFinds = (): EditingFind[] => (open && open !== STYLE.id && findsOf(open)) || [];

	/** Asks the helper about the text as it is now, one question at a time; if the text has moved on by the answer, asks again. */
	const ask = async (): Promise<void> => {
		if (asking || text === null || text === reportText) return;
		asking = true;
		const [askedPath, asked] = [path, text];
		let answer: CheckReport | null = null;
		try {
			answer = await model.controller.checkText(asked, [...model.knownNames()]);
		} catch {
			// Said in the tool itself; the next check tries again.
		}
		asking = false;
		if (path === null) return;
		if (path !== askedPath || model.editors?.liveText(path) !== asked) return checkSoon();
		failed = answer === null;
		report = answer;
		reportText = answer && asked;
		helped = null;
		readReport();
		draw();
	};
	const readReport = (): void => {
		if (report && text !== null && reportText === text) helped = helperFinds(text, report, model.narrationTense(), model.knownNames());
	};

	/** The Tenses tool's choice: the tense the story is told in, which starts as the one most of the chapter's verbs are in. */
	const tenseChoice = (): HTMLElement => {
		const choose = (tense: NarrationTense): void => {
			model.setNarrationTense(tense);
			readReport();
			draw();
			card.querySelector<HTMLElement>(`[data-tense="${tense}"]`)?.focus();
		};
		const option = (tense: NarrationTense, label: string): HTMLElement =>
			el("button", { class: `sf-swatch${helped?.tense === tense ? " is-chosen" : ""}`, dataset: { tense }, attrs: { type: "button", role: "radio", "aria-checked": String(helped?.tense === tense) }, on: { click: () => choose(tense) }, text: label });
		return el("div", { class: "sf-editing-choice", attrs: { role: "radiogroup", "aria-label": "This story is told in" } }, el("span", { text: "Told in" }), option("past", "Past"), option("present", "Present"));
	};

	const findRow = (find: EditingFind): HTMLElement => {
		const before = text!.slice(Math.max(0, find.from - 24), find.from).replace(/^[\s\S]*\n/, "");
		const after = text!.slice(find.to, find.to + 60).replace(/\n[\s\S]*$/, "");
		const cut = before.length === 24 ? before.replace(/^\S*\s/, "…") : before;
		const parts = find.words === undefined ? [cut, el("strong", { text: text!.slice(find.from, find.to) }), after] : [text!.slice(find.from, find.from + 120)];
		return el(
			"button",
			{ class: "sf-editing-find", attrs: { type: "button" }, on: { click: () => path && model.editors?.goTo(path, find) } },
			el("span", { class: "sf-editing-words" }, el("span", { class: "sf-editing-snippet" }, ...parts), find.note ? el("span", { class: "sf-editing-note", text: find.note }) : null),
			find.words === undefined ? null : el("span", { class: "sf-editing-count", text: `${find.words} words` }),
		);
	};

	const draw = (): void => {
		const scrolled = card.scrollTop;
		nothing.hidden = finds !== null;
		for (const r of rows) {
			const answered = findsOf(r.check.id);
			const found = answered ?? [];
			const isOpen = finds !== null && open === r.check.id;
			r.button.hidden = finds === null;
			r.count.textContent = answered ? String(found.length) : failed ? "–" : "…";
			r.button.setAttribute("aria-expanded", String(isOpen));
			r.button.classList.toggle("is-active", isOpen);
			r.body.hidden = !isOpen;
			if (!isOpen) fill(r.body);
			else {
				const more = found.length - MOST_LISTED;
				fill(
					r.body,
					el("p", { class: "sf-editing-hint", text: r.check.hint }),
					r.check.id === "grammar" && failed ? el("p", { class: "sf-editing-hint", text: "The checker couldn’t be started, so only doubled words are shown." }) : null,
					r.check.id === "tenses" && helped ? tenseChoice() : null,
					...found.slice(0, MOST_LISTED).map(findRow),
					found.length === 0 ? el("p", { class: "sf-editing-hint", text: answered ? "None in this chapter." : failed ? "The checker couldn’t be started, so there is nothing to show." : "Checking…" }) : null,
					more > 0 ? el("p", { class: "sf-editing-hint", text: `And ${more} more, marked in the chapter.` }) : null,
				);
			}
		}
		const styleOpen = finds !== null && isStyle(open);
		style.button.hidden = finds === null;
		for (const l of Object.values(lengths)) l.draw();
		style.count.textContent = String(rows.reduce((sum, r) => sum + (r.check.style ? (findsOf(r.check.id)?.length ?? 0) : 0), 0));
		style.button.setAttribute("aria-expanded", String(styleOpen));
		style.button.classList.toggle("is-active", styleOpen);
		style.body.hidden = !styleOpen;
		card.scrollTop = scrolled;
		const deep = depth.marks();
		if (path) model.editors?.markText(path, deep ?? openFinds(), deep ? "depth" : (open ?? ""));
	};

	const check = (): void => {
		text = path ? (model.editors?.liveText(path) ?? null) : null;
		const examined = text === null ? null : examineChapter(text, model.knownNames());
		finds = examined?.finds ?? null;
		scores = examined?.scores ?? null;
		drawScores(scores);
		readReport();
		draw();
		void ask();
	};
	const checkSoon = debounce(check, WAIT_MS);

	const leave = (): void => {
		checkSoon.cancel();
		stopWatching?.();
		stopWatching = null;
		if (path) model.editors?.markText(path, []);
		path = null;
		report = reportText = helped = null;
		failed = false;
	};

	/** Follows the chapter that is open while the editing side is showing, and nothing otherwise. */
	const follow = (): void => {
		const showing = SIDES[model.nav.face].tools;
		host.hidden = !showing;
		if (!showing) drawScores((scores = null));
		const now = showing && model.running ? model.currentChapterPath() : null;
		if (now === path) return;
		leave();
		path = now;
		depth.reset(now);
		if (now === null) return check();
		stopWatching = model.editors!.watchText(now, {
			reset: check,
			update: (changes) => {
				// Until the next check, each find keeps to its own words, so choosing one straight after typing still goes to the right place.
				for (const f of new Set([...openFinds(), ...Object.values(helped?.finds ?? {}).flat(), ...(scores?.sentences ?? []), ...(scores?.paragraphs ?? [])])) {
					f.from = changes.mapPos(f.from, 1);
					f.to = Math.max(f.from, changes.mapPos(f.to, -1));
				}
				depth.moved(changes);
				checkSoon();
			},
		});
	};
	draw();
	drawScores(null);
	follow();
	const offs = [model.subscribe(["nav", "face", "project"], follow), model.subscribe(["codex", "settings"], () => {
		if (!path) return;
		reportText = null; // the names may have changed, so the same words are asked about again
		checkSoon();
	})];
	return () => {
		offs.forEach((off) => off());
		leave();
	};
}
