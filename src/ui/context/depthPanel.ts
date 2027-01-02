import type { ChangeDesc } from "@codemirror/state";
import type { DepthFlag, DepthReport } from "../../../shared/checking/depth";
import { el, fill } from "../kit/dom";
import { attachTooltip } from "../kit/tooltip";

interface Place {
	from: number;
	to: number;
}
type ListId = "neutral" | "bare" | "filters";
/** The senses with a row of their own in the table; the rest share one. */
const FIVE = ["Sight", "Sound", "Touch", "Smell", "Taste"];
const MOST_LISTED = 200;
const NS = "http://www.w3.org/2000/svg";
const MAP_HEIGHT = 30;

/** How far through the chapter, in words. */
function whereabouts(at: number): string {
	const places: [number, string][] = [[0.2, "a fifth of the way"], [0.25, "a quarter of the way"], [0.33, "a third of the way"], [0.5, "halfway"], [0.67, "two thirds of the way"], [0.75, "three quarters of the way"], [0.9, "nine tenths of the way"]];
	return `about ${places.reduce((a, b) => (Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a))[1]} through`;
}

export interface DepthHooks {
	/** Looks at the chapter as it is now; null when none is open. */
	examine(): { text: string; report: DepthReport } | null;
	goTo(place: Place): void;
	/** The point-of-view character's name, or null. */
	viewpoint(): string | null;
	/** The open list changed, or what is in it did: the marks in the chapter want setting again. */
	onMarks(): void;
}
export interface DepthPanel {
	/** What is marked in the chapter, or null with no list open. */
	marks(): Place[] | null;
	/** Puts the open list away, for a tool above that is being opened. */
	closeList(): void;
	/** Another chapter, or none: back to a closed row. */
	reset(path: string | null): void;
	/** The author typed. */
	moved(changes: ChangeDesc): void;
}

/**
 * Depth Check (docs/depth-check.md), the last row of Style: closed until the author asks, and then a map of where the senses fall, the
 * stretches worth a look, the opening's senses, and three lists that can be marked in the chapter one at a time. It never runs by itself: after an
 * edit it says that the chapter has changed and waits to be asked. It gives no score, suggests no wording and changes nothing.
 */
export function mountDepthPanel(host: HTMLElement, scroller: HTMLElement, hooks: DepthHooks): DepthPanel {
	let path: string | null = null;
	let shown: { text: string; report: DepthReport } | null = null;
	let changed = false;
	let list: ListId | null = null;
	/** What the author has dismissed, by chapter, while the app is open. Known by its words and those around it, so an edit elsewhere doesn't bring it back. */
	const dismissed = new Map<string, Set<string>>();
	/** Each find's key and the words around it, as they were when it was found: its place moves with the typing, and these don't. */
	let said = new Map<Place, { key: string; before: string; words: string; after: string }>();

	const value = el("span", { class: "sf-editing-count", text: "Run" });
	const button = el("button", { class: "sf-editing-tool", dataset: { editTool: "depth" }, attrs: { type: "button", "aria-expanded": "false", "aria-controls": "sf-depth" }, on: { click: () => (shown ? close() : (run(), toTop())) } }, el("span", { class: "sf-editing-name", text: "Depth Check" }), value);
	attachTooltip(button, "Where the senses fall in this chapter, and what to look at. Runs only when you ask.");
	const body = el("div", { class: "sf-depth", dataset: { editTool: "depth" }, attrs: { id: "sf-depth", role: "region", "aria-label": "Depth Check" } });
	host.append(button, body);

	const run = (): void => {
		const found = hooks.examine();
		if (!found) return;
		shown = found;
		changed = false;
		said = new Map();
		const { text, report } = found;
		const note = (kind: string, places: readonly Place[]): void => {
			for (const p of places) {
				const words = text.slice(p.from, p.to);
				said.set(p, {
					key: [kind, text.slice(Math.max(0, p.from - 20), p.from), words.length > 80 ? words.slice(0, 40) + words.slice(-40) : words, text.slice(p.to, p.to + 20)].join("\u0001"),
					before: text.slice(Math.max(0, p.from - 14), p.from).replace(/^[\s\S]*\n/, "").replace(/^\S*\s(?=\S)/, (cut) => (p.from > 14 ? "…" : cut)),
					words,
					after: text.slice(p.to, p.to + 60).replace(/\n[\s\S]*$/, ""),
				});
			}
		};
		note("neutral", report.hits.filter((h) => h.opening && !h.opinion));
		note("bare", report.nouns.filter((n) => n.rung === 1));
		note("filters", report.filters.filter((f) => f.opening));
		for (const f of report.flags) note(f.kind, [f]);
		draw();
		hooks.onMarks();
	};
	/** It is the last row, so what it has to show would open out of sight. */
	const toTop = (): void => void (scroller.scrollTop += button.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 6);
	const close = (): void => {
		shown = null;
		list = null;
		draw();
		hooks.onMarks();
	};

	const stays = (p: Place): boolean => p.to > p.from && said.has(p) && !dismissed.get(path ?? "")?.has(said.get(p)!.key);
	const placesOf = (id: ListId): Place[] => {
		const r = shown!.report;
		return (id === "neutral" ? r.hits.filter((h) => h.opening && !h.opinion) : id === "bare" ? r.nouns.filter((n) => n.rung === 1) : r.filters.filter((f) => f.opening)).filter(stays);
	};
	const dismiss = (p: Place): void => {
		if (!path) return;
		dismissed.set(path, (dismissed.get(path) ?? new Set()).add(said.get(p)!.key));
		draw();
		hooks.onMarks();
	};
	const withDismiss = (p: Place, what: string, row: HTMLElement): HTMLElement => el("div", { class: "sf-depth-item" }, row, el("button", { class: "sf-depth-dismiss", text: "×", attrs: { type: "button", "aria-label": `Dismiss ${what}` }, on: { click: () => dismiss(p) } }));

	const map = (r: DepthReport): SVGElement => {
		const svg = document.createElementNS(NS, "svg");
		const n = Math.max(1, r.windows.length);
		const most = Math.max(1, ...r.windows.map((w) => w.density));
		svg.setAttribute("class", "sf-depth-map");
		svg.setAttribute("viewBox", `0 0 1000 ${MAP_HEIGHT}`);
		svg.setAttribute("preserveAspectRatio", "none");
		svg.setAttribute("role", "img");
		svg.setAttribute("aria-label", `Sense words through the chapter: ${r.hits.length} in ${r.words} words`);
		const draw = (kind: string, d: string): void => {
			const shape = document.createElementNS(NS, "path");
			shape.setAttribute("class", `is-${kind}`);
			shape.setAttribute("d", d);
			svg.append(shape);
		};
		const box = (x: number, y: number, w: number, h: number): string => `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`;
		const [step, foot] = [1000 / n, MAP_HEIGHT - 5]; // the foot is kept for the flags' line
		draw("opening", box(0, 0, r.openingShare * 1000, foot));
		const bars = r.windows.map((w, i) => ({ x: i * step, still: (w.density / most) * w.still * foot, woven: (w.density / most) * (1 - w.still) * foot }));
		draw("woven", bars.map((b) => box(b.x, foot - b.woven, step * 0.8, b.woven)).join(""));
		draw("static", bars.map((b) => box(b.x, foot - b.woven - b.still, step * 0.8, b.still)).join(""));
		draw("break", r.breaks.map((at) => box(at * 1000, 0, 2, foot)).join(""));
		draw("flag", r.flags.filter(stays).map((f) => box(f.at * 1000, MAP_HEIGHT - 3, Math.max(8, share(r, f) * 1000), 3)).join(""));
		svg.addEventListener("click", (e) => {
			const at = svg.getBoundingClientRect();
			const w = r.windows[Math.min(n - 1, Math.floor(((e.clientX - at.left) / at.width) * n))];
			if (w && w.to > w.from) hooks.goTo({ from: w.from, to: w.from + 1 });
		});
		return svg;
	};
	/** How much of the chapter a flag covers, near enough for a line under a map. */
	const share = (r: DepthReport, f: DepthFlag): number => (f.to - f.from) / Math.max(1, r.windows[r.windows.length - 1].to - r.windows[0].from);

	const say = (f: DepthFlag): string => {
		const where = whereabouts(f.at);
		if (f.kind === "silence") return `A long stretch with no sense touched, ${where}.`;
		const fresh = f.fresh!.slice(0, 5).join(", ");
		return `${f.static ? "A stretch of description" : "A stretch fuller than the opening"}, ${where}. ${fresh ? `New since the opening: ${fresh}${f.fresh!.length > 5 ? " and more" : ""}.` : "Nothing new since the opening."}`;
	};

	const table = (r: DepthReport): HTMLElement => {
		const others = r.opening.filter((o) => !FIVE.includes(o.sense) && o.present > 0);
		const row = (name: string, present: number, opinion: number): HTMLElement => el("tr", {}, el("th", { text: name, attrs: { scope: "row" } }), el("td", { text: String(present) }), el("td", { text: present ? String(opinion) : "–" }));
		return el(
			"table",
			{ class: "sf-depth-table" },
			el("tr", {}, el("th", { text: "In the Opening", attrs: { scope: "col" } }), el("th", { text: "Present", attrs: { scope: "col" } }), el("th", { text: "Opinion", attrs: { scope: "col" } })),
			...FIVE.map((name) => r.opening.find((o) => o.sense === name)!).map((o) => row(o.sense, o.present, o.opinion)),
			...others.map((o) => row(o.sense, o.present, o.opinion)),
		);
	};

	const LISTS: { id: ListId; label: string; hint: () => string }[] = [
		{ id: "neutral", label: "Neutral Details", hint: () => `Sense details in the opening with no sign of an opinion. What does ${hooks.viewpoint() ?? "your character"} think of each?` },
		{ id: "bare", label: "Bare Nouns", hint: () => "Things the opening names and gives no picture of." },
		{ id: "filters", label: "Filter Words", hint: () => "Words in the opening that stand between the reader and the detail." },
	];
	const listRows = (id: ListId, label: string, hint: string): (HTMLElement | null)[] => {
		const places = placesOf(id);
		const open = list === id;
		const more = places.length - MOST_LISTED;
		return [
			el("button", { class: `sf-editing-tool${open ? " is-active" : ""}`, dataset: { editTool: "depth", list: id }, attrs: { type: "button", "aria-expanded": String(open) }, on: { click: () => ((list = open ? null : id), draw(), hooks.onMarks(), body.querySelector<HTMLElement>(`[data-list="${id}"]`)?.focus({ preventScroll: true })) } }, el("span", { class: "sf-editing-name", text: label }), el("span", { class: "sf-editing-count", text: String(places.length) })),
			open ? el("p", { class: "sf-editing-hint", text: places.length ? hint : "None in the opening." }) : null,
			...(open
				? places.slice(0, MOST_LISTED).map((p) => {
						const s = said.get(p)!;
						return withDismiss(p, `“${s.words}”`, el("button", { class: "sf-editing-find", attrs: { type: "button" }, on: { click: () => hooks.goTo(p) } }, el("span", { class: "sf-editing-words" }, el("span", { class: "sf-editing-snippet" }, s.before, el("strong", { text: s.words }), s.after))));
					})
				: []),
			open && more > 0 ? el("p", { class: "sf-editing-hint", text: `And ${more} more, marked in the chapter.` }) : null,
		];
	};

	const draw = (): void => {
		button.setAttribute("aria-expanded", String(!!shown));
		value.textContent = shown ? "Close" : "Run";
		button.classList.toggle("is-active", !!shown);
		body.hidden = !shown;
		if (!shown) return fill(body);
		const r = shown.report;
		const scrolled = scroller.scrollTop;
		const flags = r.flags.filter(stays);
		const rungs = [1, 2, 3].map((n) => r.nouns.filter((x) => x.rung === n).length);
		const hint = (text: string): HTMLElement => el("p", { class: "sf-editing-hint", text });
		fill(
			body,
			changed ? el("div", { class: "sf-depth-stale" }, hint("The chapter has changed since."), el("button", { class: "sf-swatch", text: "Check Again", attrs: { type: "button" }, on: { click: run } })) : null,
			...(r.words === 0
				? [hint("Nothing to look at yet.")]
				: [
						map(r),
						hint("Blue is description, grey is woven into action. The shaded part is the opening, and a line beneath is worth a look."),
						...flags.map((f) => withDismiss(f, "this stretch", el("button", { class: "sf-editing-find sf-depth-flag", text: say(f), attrs: { type: "button" }, on: { click: () => hooks.goTo(f) } }))),
						table(r),
						hint(`The opening names ${rungs[0] + rungs[1] + rungs[2]} plain things: ${rungs[0]} bare, ${rungs[1]} with a picture, and ${rungs[2]} with an opinion too.`),
						...LISTS.flatMap((l) => listRows(l.id, l.label, l.hint())),
					]),
		);
		scroller.scrollTop = scrolled;
	};
	draw();

	return {
		marks: () => (shown && list ? placesOf(list) : null),
		closeList() {
			if (!list) return;
			list = null;
			draw();
		},
		reset(now) {
			path = now;
			shown = null;
			list = null;
			button.hidden = now === null;
			draw();
		},
		moved(changes) {
			if (!shown) return;
			const { hits, nouns, filters, windows, flags } = shown.report;
			for (const p of [...hits, ...nouns, ...filters, ...windows, ...flags]) {
				p.from = changes.mapPos(p.from, 1);
				p.to = Math.max(p.from, changes.mapPos(p.to, -1));
			}
			if (changed) return;
			changed = true;
			draw();
		},
	};
}
