/**
 * The one object the interface reads from and acts through (docs/interface.md §1.1). It wraps the app
 * controller (open, create, watcher, backups, closing) and the notices, and tells regions which topic
 * changed so each redraws only its own subtree. Editors are never redrawn by a topic.
 */
import type { NarrationTense } from "../../shared/checking/tenses";
import { clampPx, convertUnit, displayWidths, DEFAULT_LEFT_WIDTH_PX, DEFAULT_LORE_WIDTH_PX, DEFAULT_WIDTH_UNIT, fromPx, rangeIn, toPx, type Panel, type PanelWidths, type Range, type WidthUnit } from "./panelWidths";
import type { AppController, CoverTarget, OpenOutcome, Running } from "../app/appLife";
import type { MachineProjectState, StatsCount, ViewWidths } from "../app/settings";
import type { TypingEditorOptions } from "../../shared/editor/typingAids";
import { codexEditorLinks, type CodexLinks } from "./editor/codexLinks";
import { collectCodexLinkEntries, linkWorldOf } from "../core/codexLinkSource";
import { codexNameClash, createCodexNote, getCodexEntryType, getCodexTypes, isCodexNoteArchived } from "../core/codex";
import { buildNameIndex, EMPTY_NAMES, type NameIndex } from "../../shared/editor/typing/names";
import { collectNameSources } from "../core/typing/nameSources";
import { withEntry } from "../../shared/editor/typing/lists";
import type { CycleLength } from "../core/cyclingGuide";
import { type SettingReplaced, type TypewriterLine, setSetting } from "../app/settings";
import { settingName, settingValue } from "./screens/settingNames";
import { getBookChapters, readBookFrontmatter, removeBookCover, writeBookCoverName } from "../core/book";
import { createContinuingChapter } from "../core/chapterCreation";
import type { CreateProjectOptions } from "../core/openProject";
import { bookBackstagePath, libraryChapterPath, seriesBackstagePath } from "../core/paths";
import { getSeriesBooks, removeSeriesCover, writeSeriesCoverName } from "../core/series";
import { storytellingCodexClickAction } from "../view/codexOpenTarget";
import { commitFocusedFields, rescueFocusedFields } from "./commitOnClose";
import { NoticeCenter } from "./kit/notices";
import { SIDES } from "./sides";
import { IDEAS_NAME } from "./ideas/ideasName";
import type { IdeasScreen } from "./ideas/ideasScreen";
import type { EditorHost } from "./editor/editorHost";

export type Topic = "recent" | "project" | "library" | "codex" | "archive" | "stats" | "settings" | "face" | "notices" | "nav" | "sessions";

/** The sides: storytelling, editing (built from storytelling's parts) and the library. What each is made of is in `sides.ts`. */
export type Face = "storytelling" | "editing" | "storyforge";
/** What the workspace shows on the storyForge face: the open chapter, or the overview of the selected tab. */
export type CentreView = "chapter" | "overview";
export type ForgeTab = "codex" | "series" | "novel" | "archive";

/** Where the author is: the face, the storyForge tab, the selected novel and chapter, and the layout of the panels. */
export interface Nav {
	face: Face;
	forgeTab: ForgeTab;
	/** Not persisted: the app opens on the chapter. */
	centreView: CentreView;
	/** The novel being written: the selected novel's folder name. */
	book: string | null;
	/** The library side's chosen novel (Brief 19, decisions 140 and 143): chosen on the series tab or the novel tab's selector, shown in the context panel. Session only; it never changes `book`, and is cleared only when the novel being written changes. */
	libraryBook: string | null;
	/** The last chapter written in each novel (by folder), remembered on this computer for "Write this novel" (Brief 19). */
	lastChapters: Record<string, string>;
	/** The names Windows can't hold that the author was told about (Brief 22): the list is shown again only when others appear. */
	windowsNamesSeen: string[];
	/** The tense each novel is told in, where the author has said (the editing side's Tenses tool). */
	narrationTenses: Record<string, NarrationTense>;
	/** The selected chapter's filename. */
	chapter: string | null;
	collapsedCodex: Set<string>;
	/** Panel widths in `widthUnit` (Fix 5): the left panel on each side, and the context panel. */
	storyWidth: number;
	libraryWidth: number;
	loreWidth: number;
	widthUnit: WidthUnit;
	/** Round five: the side panels' widths (left and context) per view, in `widthUnit`. */
	viewWidths: Record<WidthView, ViewWidths>;
	/** "Keep the panels the same width". */
	widthsLinked: boolean;
	/** The same switch for the other views that offer it (Brief 19: the Codex and Archive rows). Absent means off. */
	linkedViews: Partial<Record<"series" | "novel" | "codex" | "archive", boolean>>;
	/** View ▸ Show or Hide Context. */
	loreHidden: boolean;
	/** The chapter card sizes of 1.6 and earlier: no longer used (Brief 14), carried through every save exactly as read, never interpreted or rewritten. */
	cardTiers?: unknown;
	/** Which count the stats panel shows. */
	statsCount: StatsCount;
}

/** What Story ▸ Archive and Rename… act on: the last thing the author picked in a list. */
export type Selection =
	| { kind: "chapter"; book: string; filename: string }
	| { kind: "codex-note"; path: string }
	| { kind: "codex-folder"; id: string; path?: string }
	| { kind: "novel"; book: string };

/** The views that have their own side-panel widths (round five): the storytelling side and the library side's four tabs. */
export type WidthView = "storytelling" | "series" | "novel" | "codex" | "archive";
export const WIDTH_VIEWS: readonly WidthView[] = ["storytelling", "series", "novel", "codex", "archive"];

const machineDefaults = (): MachineProjectState => ({ selectedNovel: null, selectedObject: null, collapsedCodexFolderIds: [] });

/**
 * The stored widths of a project (Fix 5). Before 1.5.0 only `leftWidth` (for both sides) and `loreWidth` were kept, in pixels;
 * with no switch stored the panels are linked, so all three take the storytelling side's width, shown in percent (decision 77).
 */
function initialWidths(m: MachineProjectState, win: number): Pick<Nav, "storyWidth" | "libraryWidth" | "loreWidth" | "viewWidths" | "widthUnit" | "widthsLinked" | "linkedViews"> {
	const unit: WidthUnit = m.widthUnit ?? DEFAULT_WIDTH_UNIT;
	const linked = m.widthsLinked ?? true;
	const fresh = m.widthUnit === undefined; // figures are pixels
	const asPx = (v: number | undefined, fallback: number): number => toPx(v ?? fallback, fresh ? "px" : unit, win);
	const story = asPx(m.leftWidth, DEFAULT_LEFT_WIDTH_PX);
	const library = linked ? story : asPx(m.libraryWidth, m.leftWidth === undefined ? DEFAULT_LEFT_WIDTH_PX : story);
	const lore = linked ? story : asPx(m.loreWidth, DEFAULT_LORE_WIDTH_PX);
	const lv = m.widthsLinkedViews ?? {};
	const out = (px: number, key: Panel): number => fromPx(clampPx(key, linked, px), unit, win);
	const [storyOut, libraryOut, loreOut] = [out(story, "story"), out(library, "library"), out(lore, "lore")];
	// Round five: today's widths are the starting values of all three sets; a set already stored is read as it is (in the stored unit).
	// The same-width switch is the storytelling set's alone (round five); series and novel are always two figures.
	const set = (s: ViewWidths | undefined, left: number, linkedSet: boolean): ViewWidths => (s ? { left: fromPx(clampPx("story", linkedSet, toPx(s.left, unit, win)), unit, win), lore: fromPx(clampPx("lore", linkedSet, toPx(s.lore, unit, win)), unit, win) } : { left, lore: loreOut });
	return {
		storyWidth: storyOut,
		libraryWidth: libraryOut,
		loreWidth: loreOut,
		viewWidths: { storytelling: set(m.storytellingWidths, storyOut, linked), series: set(m.seriesWidths, libraryOut, false), novel: set(m.novelWidths, libraryOut, false), codex: set(m.codexWidths, libraryOut, !!lv.codex), archive: set(m.archiveWidths, libraryOut, !!lv.archive) },
		widthUnit: unit,
		widthsLinked: linked,
		linkedViews: { ...(lv.series ? { series: true } : {}), ...(lv.novel ? { novel: true } : {}), ...(lv.codex ? { codex: true } : {}), ...(lv.archive ? { archive: true } : {}) },
	};
}

const windowWidth = (): number => (typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 1440);

const ALL: Topic[] = ["project", "library", "codex", "archive", "stats", "settings", "face", "sessions"];

export class AppModel {
	readonly notices = new NoticeCenter();
	/** Set by the shell once the slots exist. */
	editors: EditorHost | null = null;
	/** Whether Ideas is open in place of the start screen (ideas/ideasScreen.ts). */
	ideasOpen = false;
	/** Set by Ideas while it is on the screen. */
	ideas: IdeasScreen | null = null;
	nav: Nav = { face: "storytelling", forgeTab: "novel", centreView: "chapter", book: null, libraryBook: null, lastChapters: {}, windowsNamesSeen: [], narrationTenses: {}, chapter: null, collapsedCodex: new Set(), ...initialWidths(machineDefaults(), windowWidth()), loreHidden: false, cardTiers: {}, statsCount: "day" };
	selection: Selection | null = null;
	/** What the stats' history icon does instead of opening the history: null for its dialog. The Fonts page's sample does nothing. */
	showHistory: (() => void) | null = null;
	private persistTimer: ReturnType<typeof setTimeout> | undefined;
	private listeners = new Map<Topic, Set<() => void>>();

	constructor(readonly controller: AppController) {
		// Everything the controller does on its own (an outside change applied, a project opened) touches all topics.
		controller.onChange = () => this.touch(...ALL);
		controller.onSettingsProblem = (kind, version) => {
			if (kind === "unreadable") this.notices.notify({ kind: "warning", text: "The project’s settings file can’t be read, so settings stay as they were and can’t be changed until it can.", key: "settings-file", ms: 12000 });
			else if (kind === "absent") this.notices.notify({ kind: "warning", text: "The project’s settings file has gone. Settings stay as they are for now, and return to their defaults when the project next opens.", key: "settings-file", ms: 12000 });
			else
				this.notices.notify({
					kind: "warning",
					text: `This project was upgraded elsewhere by a newer Story Studio (format ${version}). Settings can’t be changed now. Close and reopen it to open it read-only; what you have typed is saved first.`,
					key: "settings-file",
					sticky: true,
					actions: [{ label: "Close and Reopen", onClick: () => void this.openRecent(0) }],
				});
			this.touch("settings");
		};
		controller.onSettingsChanged = () => this.touch("settings", "library", "nav", "face", "stats");
		// The names the autocorrect knows come from the Codex: collect them again when it or the project changes.
		this.subscribe(["codex", "project", "library", "archive"], () => void this.namesVersion++);
		// A field being edited when the app closes is committed first (docs/story-shape.md §5.3).
		controller.registerCloseCommit({ commit: commitFocusedFields, rescue: rescueFocusedFields });
		// A writing session started or ended: the history view and the stats panel redraw.
		controller.onSessionChange = () => this.touch("sessions", "stats");
		// Quietly, once: writing is unaffected (docs/sessions.md §8).
		controller.onSessionFailure = () => this.notices.notify({ kind: "error", text: "Writing sessions couldn't be saved. Your writing is not affected.", key: "sessions-failed" });
	}

	get running(): Running | null {
		return this.controller.running;
	}

	/**
	 * Works out where the author is when a project opens: the face and tab from the project's preferences
	 * (decision 23), the novel and chapter from where they were on this computer (or the first of each),
	 * and the panel widths. Opens nothing.
	 */
	initNav(): void {
		const running = this.running;
		if (!running) return;
		const project = running.opened.project;
		const settings = running.settings.values;
		const machine: MachineProjectState = running.machineState;
		const { ordered, unplaced } = getSeriesBooks(project);
		const books = [...ordered, ...unplaced].map((b) => b.name);
		const book = machine.selectedNovel && books.includes(machine.selectedNovel) ? machine.selectedNovel : (books[0] ?? null);
		let chapter: string | null = null;
		if (book) {
			const chapters = getBookChapters(project, book);
			const names = [...chapters.ordered, ...chapters.unplaced].map((c) => c.name);
			chapter = machine.selectedObject && names.includes(machine.selectedObject) ? machine.selectedObject : (chapters.ordered[0]?.name ?? null);
		}
		this.nav = {
			face: settings.autoFocus ? "storytelling" : "storyforge",
			forgeTab: settings.layout === "codex" ? "codex" : settings.layout === "seriesBrowse" ? "series" : "novel",
			centreView: "chapter",
			book,
			libraryBook: null,
			lastChapters: { ...(machine.lastChapters ?? {}) },
			windowsNamesSeen: [...(machine.windowsNamesSeen ?? [])],
			narrationTenses: { ...(machine.narrationTenses ?? {}) },
			chapter,
			collapsedCodex: new Set(machine.collapsedCodexFolderIds),
			...initialWidths(machine, windowWidth()),
			loreHidden: machine.loreHidden === true,
			...(machine.cardTiers !== undefined ? { cardTiers: machine.cardTiers } : {}),
			statsCount: machine.statsCount ?? "day",
		};
		if (book && chapter) this.nav.lastChapters[book] ??= chapter;
		this.lastWritingSide = "storytelling";
		this.selection = null;
	}

	/** Chooses a novel on the library side (the series tab, or the novel tab's selector): it is shown in the context panel and nothing else changes. `nav.book`, the chapter and the editor are untouched (decision 143, option A). */
	chooseNovel(book: string): void {
		if (this.nav.libraryBook === book) return;
		this.nav.libraryBook = book;
		this.select({ kind: "novel", book });
	}

	/** The novel the library side shows: the chosen one, else the one being written. */
	get shownBook(): string | null {
		return this.nav.libraryBook ?? this.nav.book;
	}

	/**
	 * A click (or Return, or Space) on the library side's chosen Codex entry or archived item again deselects it (Tweaks 2 §1.5): the page goes back to its empty state. A note with
	 * unsaved text is saved first, by the editors' own close route (as when switching to another entry). Any other entry opens as before.
	 */
	async toggleLibrarySlot(slot: "codex" | "archive", path: string): Promise<void> {
		const editors = this.editors;
		if (!editors) return;
		const showing = editors.pathIn(slot);
		if (showing && this.canonical(showing) === this.canonical(path)) await editors.close(slot);
		else await editors.open(slot, path);
		this.touch("nav", "codex", "archive");
	}

	/**
	 * The chapter the novel tab shows (Tweaks 2 §1.8): the chosen one (`nav.chapter`, the one being worked on) when the novel shown is the one being written, else the shown
	 * novel's first placed chapter, so something is always chosen there. An automatic choice only shows: `nav.chapter` and the storytelling side change only when the author clicks a chapter.
	 */
	get shownChapter(): string | null {
		const book = this.shownBook;
		const running = this.running;
		if (!book || !running) return null;
		if (this.nav.book === book && this.nav.chapter) return this.nav.chapter;
		return getBookChapters(running.opened.project, book).ordered[0]?.name ?? null;
	}

	/** Sets the novel and chapter being written. The library's chosen novel is cleared only when the novel changes, not when another chapter of the same novel is chosen. */
	private setWritten(book: string, chapter: string | null): void {
		if (this.nav.book !== book) this.nav.libraryBook = null;
		this.nav.book = book;
		this.nav.chapter = chapter;
		if (chapter) this.nav.lastChapters[book] = chapter;
	}

	/** File ▸ New Chapter, and the navigator's "add the next chapter": a chapter at the end of the novel, opened. */
	async addNextChapter(): Promise<void> {
		const running = this.running;
		const { book, chapter } = this.nav;
		if (!running) return void this.notices.notify({ kind: "warning", text: "Open a project first." });
		if (running.readOnlyReason) return void this.notices.notify({ kind: "warning", text: "This project is open read-only." });
		if (!book) return void this.notices.notify({ kind: "warning", text: "This project has no novel yet." });
		await this.guard(async () => {
			const created = await createContinuingChapter(running.opened.project, book, null); // a true append (decision 81): the end of the novel, whichever chapter is open
			this.touch("library", "stats");
			await this.openChapter(book, created.filename);
		}, "create the chapter");
	}

	/** Remembers what the author picked, for the Story menu. */
	select(selection: Selection): void {
		this.selection = selection;
		this.touch("nav");
	}

	/** View ▸ Show or Hide Context. */
	toggleLoreSlot(): void {
		this.nav.loreHidden = !this.nav.loreHidden;
		this.persistSoon();
		this.touch("nav");
	}

	/**
	 * "Write this novel" (Brief 19 §1.4, route 2): the library's chosen novel becomes the one being written, reopening the last chapter written in it (or its
	 * first placed chapter when that one is gone or there is none), by the same save-and-open route as choosing a chapter; the novel tab shows it.
	 */
	async writeNovel(book: string): Promise<void> {
		const running = this.running;
		if (!running) return;
		const chapters = getBookChapters(running.opened.project, book);
		const names = [...chapters.ordered, ...chapters.unplaced].map((c) => c.name);
		const remembered = this.nav.lastChapters[book];
		const chapter = remembered && names.includes(remembered) ? remembered : (chapters.ordered[0]?.name ?? null);
		this.nav.forgeTab = "novel"; // first: the series tab's context panel must not choose a novel again in between (Tweaks 2 §1.8)
		this.nav.centreView = "overview";
		if (chapter) await this.chooseChapter(book, chapter);
		else {
			this.setWritten(book, null);
			this.touch("nav", "stats");
		}
		this.touch("nav", "face");
	}

	/**
	 * The storytelling side's novel selector (Tweaks 1 part 2, §6.1): makes `book` the novel being written, staying on the storytelling side. The open chapter is saved
	 * first by the editors' own route (`openChapter`), then the novel's last open chapter opens, or its first placed chapter, as "Write this novel" does.
	 */
	async switchNovel(book: string): Promise<void> {
		const running = this.running;
		if (!running || book === this.nav.book) return;
		const chapters = getBookChapters(running.opened.project, book);
		const names = [...chapters.ordered, ...chapters.unplaced].map((c) => c.name);
		const remembered = this.nav.lastChapters[book];
		const chapter = remembered && names.includes(remembered) ? remembered : (chapters.ordered[0]?.name ?? null);
		if (chapter) await this.openChapter(book, chapter);
		else {
			this.setWritten(book, null);
			this.touch("nav", "stats");
		}
	}

	/** The storytelling side's series and novel names: the library side, on that tab, with its overview in the workspace. The novel name also resets the library's chosen novel to the one being written (`resetChoice`). */
	openLibraryTab(tab: ForgeTab, options: { resetChoice?: boolean } = {}): void {
		if (options.resetChoice) this.nav.libraryBook = this.nav.book;
		const overviewTab = tab === "series" || tab === "novel";
		this.nav.forgeTab = tab; // before the flip: the library side draws its tab when it is mounted
		if (SIDES[this.nav.face].writing) {
			if (overviewTab) this.forgeCentreView = "overview"; // flipFace restores this one; the editor stays mounted under the overview
			this.flipFace();
		} else {
			if (overviewTab) this.nav.centreView = "overview";
			this.touch("nav", "face");
		}
	}

	/** View ▸ Flip Side: from the library to storytelling, and from storytelling or editing to the library. */
	flipFace(): void {
		this.showSide(SIDES[this.nav.face].writing ? "storyforge" : "storytelling");
	}

	/** Moves to a side. The chapter's one editor stays open throughout, so its text, caret and undo history are the same on storytelling and editing. */
	showSide(side: Face): void {
		const from = this.nav.face;
		if (side === from) return;
		// The writing sides always show the chapter; coming back to the library restores what the centre showed on leaving it.
		if (from === "storyforge") this.forgeCentreView = this.nav.centreView;
		else if (side === "storyforge") this.nav.centreView = this.forgeCentreView;
		this.nav.face = side;
		if (SIDES[side].writing) {
			// Changing between storytelling and editing ends the writing session (decision 180, point 5), by way of the library too, so none is a mixture of the two.
			const sessions = this.running?.sessions;
			if (side !== this.lastWritingSide && sessions?.running) void sessions.end();
			this.lastWritingSide = side;
		}
		this.touch("face");
		// The workspace of a writing side is the chapter: a Codex note opened there from the library gives way to it.
		if (SIDES[side].writing) void this.restoreChapter();
	}

	private forgeCentreView: CentreView = "chapter";
	/** The writing side last shown: storytelling when a project opens (never editing). */
	private lastWritingSide: Face = "storytelling";

	setCentreView(view: CentreView): void {
		if (this.nav.centreView === view) return;
		this.nav.centreView = view;
		this.touch("nav");
	}

	/** True while an overview covers the workspace (the editor underneath is inert). */
	get centreCovered(): boolean {
		return this.nav.face === "storyforge" && (this.libraryTabHasLayer || (this.nav.centreView === "overview" && (this.nav.forgeTab === "series" || this.nav.forgeTab === "novel")));
	}

	/** The library side's Codex and Archive tabs: the workspace is a layer showing that tab's selected entry, or blank. */
	get libraryTabHasLayer(): boolean {
		return this.nav.forgeTab === "codex" || this.nav.forgeTab === "archive";
	}

	/** An entry is being opened in a library tab's workspace: make sure that tab is the one showing. */
	showLibraryEntry(tab: "codex" | "archive"): void {
		if (this.nav.forgeTab === tab && this.nav.face === "storyforge") return;
		this.openLibraryTab(tab);
	}

	/** Puts the selected chapter back in the workspace if something else (a Codex note opened from the library) is there. */
	async restoreChapter(): Promise<void> {
		const path = this.currentChapterPath();
		const shown = this.editors?.pathIn("centre");
		if (path && this.running?.opened.project.entry(path) && shown !== this.canonical(path)) await this.editors?.open("centre", path);
	}

	setForgeTab(tab: ForgeTab): void {
		this.nav.forgeTab = tab;
		this.touch("face");
	}

	/** The selected chapter's project path, if there is one. */
	currentChapterPath(): string | null {
		const { book, chapter } = this.nav;
		return book && chapter ? libraryChapterPath(book, chapter) : null;
	}

	/** Selects a chapter and opens it in the centre. */
	async openChapter(book: string, filename: string): Promise<void> {
		this.setWritten(book, filename);
		this.select({ kind: "chapter", book, filename });
		this.persistSoon();
		this.setCentreView("chapter");
		this.touch("nav", "stats");
		await this.editors?.open("centre", libraryChapterPath(book, filename));
	}

	/**
	 * Chooses a chapter from the library side (Brief 14 §1.7): it becomes the chapter being written, shown by the context panel here and by
	 * the storytelling side's editor when you flip. The editor switches by the same route as `openChapter` (the open chapter saved, the new
	 * one opened), but the library side keeps the view it has: an overview stays up, and the editor under it stays inert.
	 */
	async chooseChapter(book: string, filename: string): Promise<void> {
		this.setWritten(book, filename);
		this.select({ kind: "chapter", book, filename });
		this.persistSoon();
		this.touch("nav", "stats");
		await this.editors?.open("centre", libraryChapterPath(book, filename), { reveal: false });
	}

	/** Opens the selected chapter in the centre, if the centre is empty (opening a project, or the selection changing under it). */
	async ensureCentre(): Promise<void> {
		const path = this.currentChapterPath();
		if (path && this.running && this.running.opened.project.entry(path) && !this.editors?.pathIn("centre")) await this.editors?.open("centre", path);
	}

	/** A click on a Codex entry: opens it in the lore slot; clicking the entry already there closes the slot (`storytellingCodexClickAction`). */
	async toggleLore(path: string): Promise<void> {
		const editors = this.editors;
		if (!editors) return;
		const showing = editors.pathIn("lore");
		if (storytellingCodexClickAction(showing ? this.canonical(showing) : null, this.canonical(path)) === "close") await editors.close("lore");
		else await editors.open("lore", path);
		this.touch("nav");
	}

	/**
	 * What an editor needs for Codex links (Brief 20): the file its text is stored in (a link is relative to it), the project's
	 * Codex entries and how a target resolves, and how a live link opens.
	 */
	codexLinksFor(fromFile: string, live = true): CodexLinks {
		const project = () => this.running!.opened.project;
		return codexEditorLinks({
			fromFile,
			live,
			entries: () => (this.running ? collectCodexLinkEntries(project()) : []),
			world: () => linkWorldOf(project()),
			open: (path) => void this.followCodexLink(path),
		});
	}

	/**
	 * Opens the Codex entry a live link points at (decision 151): on the storytelling side in the context panel (replacing what is there,
	 * with no Back for now), on the library side in the Codex tab with the entry open in its workspace (an archived one in the Archive tab,
	 * where it opens read-only).
	 */
	async followCodexLink(path: string): Promise<void> {
		const editors = this.editors;
		const running = this.running;
		if (!editors || !running) return;
		const archived = isCodexNoteArchived(running.opened.project, path);
		if (this.nav.face === "storyforge") {
			await editors.open(archived ? "archive" : "codex", path);
		} else {
			await editors.open("lore", path);
			this.touch("nav");
		}
	}

	/** The placed chapters either side of the open one (the right-click menu's Previous and Next Chapter). Both are null in an unplaced chapter. */
	chapterNeighbours(): { previous: string | null; next: string | null } {
		const running = this.running;
		const { book, chapter } = this.nav;
		if (!running || !book || !chapter) return { previous: null, next: null };
		const ordered = getBookChapters(running.opened.project, book).ordered;
		const at = ordered.findIndex((e) => e.name === chapter);
		if (at < 0) return { previous: null, next: null };
		return { previous: ordered[at - 1]?.name ?? null, next: ordered[at + 1]?.name ?? null };
	}

	/** Previous Chapter lands at the previous chapter's end, Next Chapter at the next one's start (decision 179). The open chapter is saved by the usual route first. */
	async goToNeighbour(which: "previous" | "next"): Promise<void> {
		const book = this.nav.book;
		const target = this.chapterNeighbours()[which];
		if (!book || !target) return;
		await this.openChapter(book, target);
		this.editors?.placeCaret("centre", which === "previous" ? "end" : "start");
	}

	/** Whether any Codex note, archived or not, already has this name (case and accents ignored). */
	codexNameTaken(name: string): boolean {
		return !!this.running && codexNameClash(this.running.opened.project, "note", null, name);
	}

	/** Creates a Codex entry at the top level, with no type, by the existing route; returns its path, or null when it failed (a notice says why). */
	async createCodexEntry(name: string): Promise<string | null> {
		const running = this.running;
		if (!running || running.readOnlyReason) return null;
		const made = await this.guard(() => createCodexNote(running.opened.project, null, { filename: `${name.trim().replace(/\.md$/i, "")}.md` }), "create the Codex entry");
		if (!made) return null;
		this.touch("codex", "library");
		return made.path;
	}

	/** Show in Codex Tab: the library side's Codex tab with the entry open (an archived one in the Archive tab). */
	async showEntryInLibrary(path: string): Promise<void> {
		const running = this.running;
		const editors = this.editors;
		if (!running || !editors) return;
		const archived = isCodexNoteArchived(running.opened.project, path);
		this.openLibraryTab(archived ? "archive" : "codex");
		await editors.open(archived ? "archive" : "codex", path);
	}

	private canonical(path: string): string {
		return this.running?.opened.project.entry(path)?.path ?? path;
	}

	toggleCodexFolder(id: string): void {
		if (!this.nav.collapsedCodex.delete(id)) this.nav.collapsedCodex.add(id);
		this.persistSoon();
		this.touch("codex");
	}

	/** The view whose side-panel widths apply now: the storytelling side, or the library side's series, novel, Codex or Archive tab. */
	widthView(): WidthView {
		if (SIDES[this.nav.face].writing) return "storytelling"; // editing shares storytelling's widths, so no panel moves between the two
		return this.nav.forgeTab === "series" || this.nav.forgeTab === "novel" || this.nav.forgeTab === "archive" ? this.nav.forgeTab : "codex";
	}
	private widthSet(view: WidthView): ViewWidths {
		return this.nav.viewWidths[view];
	}
	private putWidthSet(view: WidthView, s: ViewWidths): void {
		this.nav.viewWidths[view] = { left: s.left, lore: s.lore };
	}

	/** The widths of one view as stored, for the pure functions (`story` is the left panel, `lore` the context panel). The current view's by default. */
	panelWidths(view: WidthView = this.widthView()): PanelWidths {
		const s = this.widthSet(view);
		return { story: s.left, library: s.left, lore: s.lore, unit: this.nav.widthUnit, linked: view === "storytelling" ? this.nav.widthsLinked : !!this.nav.linkedViews[view] }; // the same-width switch: the storytelling, Codex and Archive rows offer it (Brief 19)
	}

	/** The widths to draw, in pixels, at this window width: narrowed for display if the window is small, stored figures untouched. */
	displayWidths(win = windowWidth()): { left: number; lore: number } {
		return displayWidths(this.panelWidths(), "storytelling", this.nav.loreHidden, win);
	}

	private storeWidths(w: PanelWidths, view: WidthView = this.widthView(), notify = true): void {
		this.putWidthSet(view, { left: w.story, lore: w.lore });
		this.nav.widthUnit = w.unit;
		if (view === "storytelling") this.nav.widthsLinked = w.linked;
		else this.nav.linkedViews[view] = w.linked;
		this.persistSoon();
		if (notify) this.touch("nav");
	}

	/** A divider was dragged or keyed: the new width, in pixels, of the left panel or of the context panel, set for the view shown. */
	setPanelWidthPx(panel: "left" | "lore", px: number, win = windowWidth()): void {
		const w = this.panelWidths();
		const key: Panel = panel === "lore" ? "lore" : "story";
		const value = fromPx(clampPx(key, w.linked, px), w.unit, win);
		this.storeWidths(w.linked ? { ...w, story: value, library: value, lore: value } : { ...w, [key]: value }, this.widthView(), false); // the shell redraws the panels itself while dragging
	}

	/** A figure typed in settings for one view, in the current unit. Refused, with the range, when outside the limits; nothing is stored then. */
	commitTypedWidth(view: WidthView, panel: "left" | "lore" | "shared", value: number, win = windowWidth()): { ok: true } | { ok: false; range: Range } {
		const w = this.panelWidths(view);
		const key: Panel = panel === "lore" ? "lore" : "story";
		const range = rangeIn(key, w.linked, w.unit, win);
		if (!Number.isFinite(value) || value < range.min || value > range.max) return { ok: false, range };
		const v = w.unit === "px" ? Math.round(value) : Math.round(value * 10) / 10;
		this.storeWidths(w.linked ? { ...w, story: v, library: v, lore: v } : { ...w, [key === "lore" ? "lore" : "story"]: v, ...(key === "story" ? { library: v } : {}) }, view);
		return { ok: true };
	}

	/** The same-width switch of one view (the storytelling, Codex and Archive rows offer it). Turning it on gives that view's context panel the width of its left panel. */
	setWidthsLinked(on: boolean, view: WidthView = "storytelling"): void {
		const was = view === "storytelling" ? this.nav.widthsLinked : !!this.nav.linkedViews[view];
		if (was === on) return;
		if (view === "storytelling") this.nav.widthsLinked = on;
		else this.nav.linkedViews[view] = on;
		if (on) {
			const win = windowWidth();
			const s = this.widthSet(view);
			const v = fromPx(clampPx("story", true, toPx(s.left, this.nav.widthUnit, win)), this.nav.widthUnit, win);
			this.putWidthSet(view, { left: v, lore: v });
		}
		this.persistSoon();
		this.touch("nav");
	}

	/** The unit switch: each stored figure, in every view, is converted at the current window width, so nothing moves. */
	setWidthUnit(unit: WidthUnit): void {
		const old = this.nav.widthUnit;
		if (old === unit) return;
		const win = windowWidth();
		const c = (v: number): number => fromPx(toPx(v, old, win), unit, win);
		for (const view of WIDTH_VIEWS) {
			const s = this.widthSet(view);
			this.putWidthSet(view, { left: c(s.left), lore: c(s.lore) });
		}
		// The older keys stay coherent with the unit; none of them drives a panel any more.
		this.nav.storyWidth = c(this.nav.storyWidth);
		this.nav.libraryWidth = c(this.nav.libraryWidth);
		this.nav.loreWidth = c(this.nav.loreWidth);
		this.nav.widthUnit = unit;
		this.persistSoon();
		this.touch("nav");
	}

	private elisionCache: { source: readonly string[]; words: ReadonlySet<string> } = { source: [], words: new Set() };
	private namesCache: { wordList: readonly string[]; optOuts: readonly string[]; version: number; index: NameIndex } | null = null;
	/** Bumped whenever the Codex or the project changes, so the names are collected again. */
	private namesVersion = 0;
	/** Names already offered "stop correcting this?" in this session: once is enough. */
	private offeredOptOut = new Set<string>();

	/** The names the autocorrect knows (Codex titles and aliases, and the project's word list), rebuilt only when they change. */
	private nameIndex(): NameIndex {
		const running = this.running;
		const values = running?.settings.values;
		if (!running || !values) return EMPTY_NAMES;
		const c = this.namesCache;
		if (c && c.wordList === values.typingWordList && c.optOuts === values.typingNameOptOuts && c.version === this.namesVersion) return c.index;
		const index = buildNameIndex(collectNameSources(running.opened.project, values.typingWordList), values.typingNameOptOuts);
		this.namesCache = { wordList: values.typingWordList, optOuts: values.typingNameOptOuts, version: this.namesVersion, index };
		return index;
	}

	/** The project's own names (Codex titles, aliases and the word list), for the editing tools to leave alone. */
	knownNames(): Iterable<string> {
		return this.nameIndex().exact;
	}

	/** The names and aliases of the Codex's people, and of the chapter's point-of-view characters, for Depth Check to know who is acting. */
	peopleNames(): string[] {
		const project = this.running?.opened.project;
		if (!project) return [];
		const person = new Set(["person", ...getCodexTypes().filter((t) => t.parentId === "person").map((t) => t.type)]);
		return [...collectCodexLinkEntries(project).filter((e) => person.has(getCodexEntryType(project, e.path) ?? "")).flatMap((e) => [e.name, ...e.aliases]), ...this.viewpoints()];
	}
	/** The open chapter's point-of-view characters, or the novel's own. */
	private viewpoints(): string[] {
		const project = this.running?.opened.project;
		const { book, chapter } = this.nav;
		const fm = project && book ? readBookFrontmatter(project, book) : null;
		if (!fm || !chapter) return [];
		const own = fm.chapters[chapter]?.pov ?? [];
		return own.length ? own.map((r) => r.name) : fm.defaultPovName ? [fm.defaultPovName] : [];
	}
	/** The point-of-view character's name, when there is just one. */
	viewpointName(): string | null {
		const all = this.viewpoints();
		return all.length === 1 ? all[0] : null;
	}

	/** The tense the novel being written is told in, if the author has said. */
	narrationTense(): NarrationTense | null {
		return (this.nav.book && this.nav.narrationTenses[this.nav.book]) || null;
	}
	/** Says which tense the novel being written is told in. Kept on this computer with the other positions, never in the project. */
	setNarrationTense(tense: NarrationTense): void {
		if (!this.nav.book) return;
		this.nav.narrationTenses[this.nav.book] = tense;
		this.persistSoon();
	}

	/**
	 * What the typing aids in a chapter, a Codex note, a plot note, the synopsis or the series description read at every
	 * keystroke: the switches and lists of the open project (docs/typing-aids.md §8; decision 53 put the fields on the same
	 * options as the chapters). The rename, settings and search boxes take none of it (decision 47).
	 */
	typingOptions(): TypingEditorOptions {
		const values = this.running?.settings.values;
		if (!values) return { smartPunctuation: false, elisions: new Set(), nameAutocorrect: false, names: EMPTY_NAMES, shortcodes: false, shortcodeList: {}, shortcodeNames: false, shortcodeNamesHint: "Codex" };
		if (this.elisionCache.source !== values.typingElisions) this.elisionCache = { source: values.typingElisions, words: new Set(values.typingElisions.map((w) => w.toLowerCase())) };
		return {
			smartPunctuation: values.typingSmartPunctuation,
			elisions: this.elisionCache.words,
			nameAutocorrect: values.typingNameAutocorrect,
			names: this.nameIndex(),
			shortcodes: values.typingShortcodes,
			shortcodeList: values.typingShortcodeList,
			shortcodeNames: values.typingShortcodeNames,
			shortcodeNamesHint: "Codex",
			onLowercaseCorrectionUndone: (name) => this.offerToStopCorrecting(name),
		};
	}

	/** The author undid a lower-case correction: offer, quietly and once, to stop correcting that name. */
	private offerToStopCorrecting(name: string): void {
		const running = this.running;
		if (!running || running.readOnlyReason || this.offeredOptOut.has(name.toLowerCase())) return;
		this.offeredOptOut.add(name.toLowerCase());
		this.notices.notify({
			kind: "information",
			text: `Stop correcting “${name}” when it is typed in lower case?`,
			key: `opt-out-${name}`,
			actions: [
				{
					label: "Stop correcting",
					onClick: () => void this.guard(async () => {
						const current = running.settings.values.typingNameOptOuts;
						const next = withEntry(current, name, (s) => s.toLowerCase());
						this.reportReplaced(await setSetting(running.opened.project, running.settings, "typingNameOptOuts", next), next);
						this.touch("settings");
					}, "save the setting"),
				},
			],
		});
	}

	/** Where typewriter scrolling holds the caret's line (Brief 23), or null when it is off. */
	typewriterLine(): TypewriterLine | null {
		const values = this.running?.settings.values;
		return values?.typewriterScrolling ? values.typewriterLine : null;
	}

	/** The words between the cycling guide's lines (Brief 23), or null when it isn't drawn: it is off, or the chapter is open for editing (decision 181). */
	cyclingGuide(): CycleLength | null {
		const values = this.running?.settings.values;
		return values?.cyclingGuide && !SIDES[this.nav.face].tools ? values.cycleLength : null;
	}

	private typewriterToggle: Promise<unknown> = Promise.resolve();
	/** View ▸ Typewriter Scrolling: turns the setting on or off, one press at a time. */
	toggleTypewriter(): Promise<unknown> {
		return (this.typewriterToggle = this.typewriterToggle.then(async () => {
			const running = this.running;
			if (!running || running.readOnlyReason || running.settings.readOnly) return;
			await this.guard(async () => {
				const next = !running.settings.values.typewriterScrolling;
				this.reportReplaced(await setSetting(running.opened.project, running.settings, "typewriterScrolling", next), next);
				this.touch("settings");
			}, "save the setting");
		}));
	}

	/** The stats panel steps to the next count. Navigation state: this computer only, never `project.md`. */
	setStatsCount(count: StatsCount): void {
		this.nav.statsCount = count;
		this.persistSoon();
	}

	/** Where you were is saved a moment after it changes, on this computer only. */
	persistSoon(): void {
		clearTimeout(this.persistTimer);
		this.persistTimer = setTimeout(() => void this.persistNow(), 400);
	}

	async persistNow(): Promise<void> {
		clearTimeout(this.persistTimer);
		if (!this.running) return;
		const { book, chapter, collapsedCodex, storyWidth, libraryWidth, loreWidth, viewWidths, widthUnit, widthsLinked, linkedViews, loreHidden, cardTiers, statsCount, lastChapters, windowsNamesSeen, narrationTenses } = this.nav;
		try {
			await this.controller.saveMachineState({ selectedNovel: book, selectedObject: chapter, collapsedCodexFolderIds: [...collapsedCodex], leftWidth: storyWidth, libraryWidth, loreWidth, widthUnit, widthsLinked, ...(Object.keys(linkedViews).length ? { widthsLinkedViews: linkedViews } : {}), storytellingWidths: viewWidths.storytelling, seriesWidths: viewWidths.series, novelWidths: viewWidths.novel, codexWidths: viewWidths.codex, archiveWidths: viewWidths.archive, ...(loreHidden ? { loreHidden } : {}), ...(cardTiers !== undefined ? { cardTiers } : {}), ...(statsCount !== "day" ? { statsCount } : {}), ...(Object.keys(lastChapters).length ? { lastChapters } : {}), ...(windowsNamesSeen.length ? { windowsNamesSeen } : {}), ...(Object.keys(narrationTenses).length ? { narrationTenses } : {}) });
		} catch {
			/* where you were is a convenience: never worth a notice */
		}
	}

	/** Says so, quietly, when a setting the author just changed replaced a different value written elsewhere (decision 96). */
	reportReplaced(replaced: SettingReplaced | null, now: unknown): void {
		if (!replaced) return;
		const name = settingName(replaced.key);
		this.notices.notify({ kind: "information", text: `Changed “${name}” to ${settingValue(now)}. It had been changed to ${settingValue(replaced.replaced)} elsewhere; that change is replaced.`, key: `setting-replaced-${replaced.key}`, ms: 6000 });
	}

	subscribe(topics: Topic | Topic[], listener: () => void): () => void {
		const list = Array.isArray(topics) ? topics : [topics];
		for (const t of list) {
			const set = this.listeners.get(t) ?? new Set();
			set.add(listener);
			this.listeners.set(t, set);
		}
		return () => list.forEach((t) => this.listeners.get(t)?.delete(listener));
	}

	touch(...topics: Topic[]): void {
		const fire = new Set<() => void>();
		for (const t of topics) for (const l of this.listeners.get(t) ?? []) fire.add(l);
		for (const l of fire) l();
	}

	async openProject(kind: "open" | "create", create?: CreateProjectOptions): Promise<OpenOutcome | null> {
		const outcome = await this.guard(() => this.controller.openDialog(kind, create), kind === "create" ? "create the project" : "open the project");
		// A standalone novel says so through the same setting the settings view changes (decision 81): no core change.
		const running = this.running;
		if (outcome && kind === "create" && create?.standalone && running && !running.readOnlyReason) {
			await this.guard(async () => {
				await setSetting(running.opened.project, running.settings, "storyKind", "standalone");
				this.touch("settings", "nav");
			}, "record that this is one novel");
		}
		return outcome;
	}

	/** Remove from List: the entry only, never the project. No confirmation. */
	async forgetRecent(index: number): Promise<void> {
		await this.guard(() => this.controller.forgetRecent(index), "remove the project from the list");
		this.touch("recent");
	}

	/** Clear Menu: the whole list. The projects are never touched. */
	async clearRecent(): Promise<void> {
		await this.guard(() => this.controller.clearRecent(), "clear the list");
		this.touch("recent");
	}

	private ideasBusy = false;
	/** One at a time: a double click must not open two pickers. */
	private async withIdeasPicker(action: () => Promise<void>, what: string): Promise<void> {
		if (this.ideasBusy) return;
		this.ideasBusy = true;
		await this.guard(action, what);
		this.ideasBusy = false;
	}

	/** Opens Ideas. The first time, the author chooses where the ideas are kept; cancelling that opens nothing. */
	async openIdeas(): Promise<void> {
		await this.withIdeasPicker(async () => {
			const at = (await this.controller.ideas.location()) ?? (await this.controller.ideas.pick());
			if (!at || this.running) return;
			this.ideasOpen = true;
			this.touch("project");
		}, `open ${IDEAS_NAME}`);
	}

	/** Points the app at another folder of ideas. Nothing is moved, and the author is told so. */
	async changeIdeasLocation(): Promise<void> {
		await this.withIdeasPicker(async () => {
			const before = await this.controller.ideas.location();
			const now = await this.controller.ideas.pick();
			if (!now || now.root === before?.root) return;
			this.touch("recent");
			if (before) this.notices.notify({ kind: "information", key: "ideas-location", text: `${IDEAS_NAME} now uses ${now.display}. Nothing was moved: anything in ${before.display} is still there.`, ms: 12000 });
		}, "change the location");
	}

	async openRecent(index: number): Promise<OpenOutcome | null> {
		return this.guard(() => this.controller.openRecent(index), "open the project");
	}

	/** Reveals a project-relative file in Finder (Rust checks the path and only reveals). */
	async reveal(path: string): Promise<void> {
		try {
			await this.controller.revealInFinder(path);
		} catch (e) {
			this.notices.notify({ kind: "error", text: `Could not show the file in Finder: ${(e as Error)?.message ?? String(e)}` });
		}
	}

	/** Runs an action; a failure becomes a plain notice that says what could not be done. */
	private coverFolder(target: CoverTarget): string {
		return target.kind === "series" ? seriesBackstagePath() : bookBackstagePath(target.code);
	}

	/** Lets the index see covers that Rust placed or retired (the window doesn't hear about its own picker's writes). */
	private async refreshCovers(target: CoverTarget): Promise<void> {
		const project = this.running?.opened.project;
		if (!project) return;
		for (const ext of ["png", "jpg", "gif", "webp"]) await project.refresh(`${this.coverFolder(target)}/cover.${ext}`).catch(() => undefined);
	}

	/** The cover box was clicked: Rust shows the open panel and installs the image (retiring the old cover); the name is recorded here. */
	async chooseCover(target: CoverTarget): Promise<void> {
		const running = this.running;
		if (!running || running.readOnlyReason) return;
		await this.guard(async () => {
			const name = await this.controller.pickCover(target);
			if (!name) return;
			const project = running.opened.project;
			await this.refreshCovers(target);
			try {
				if (target.kind === "series") await writeSeriesCoverName(project, name);
				else await writeBookCoverName(project, target.code, name);
			} catch (e) {
				this.notices.notify({ kind: "error", text: `The cover image was saved, but it could not be recorded in the project's details: ${(e as Error)?.message ?? String(e)}`, sticky: true });
			}
			this.touch("library", "nav");
		}, "set the cover");
	}

	/** Clears the cover and retires its file to `.trash/`. */
	async removeCover(target: CoverTarget): Promise<void> {
		const running = this.running;
		if (!running || running.readOnlyReason) return;
		await this.guard(async () => {
			if (target.kind === "series") await removeSeriesCover(running.opened.project);
			else await removeBookCover(running.opened.project, target.code);
			await this.refreshCovers(target);
			this.touch("library", "nav");
		}, "remove the cover");
	}

	async guard<T>(action: () => Promise<T>, what: string): Promise<T | null> {
		try {
			const out = await action();
			if (out && typeof out === "object" && "kind" in out && (out as { kind: string }).kind === "not-a-project") {
				this.notices.notify({ kind: "warning", text: (out as unknown as { message: string }).message });
			}
			return out;
		} catch (e) {
			this.notices.notify({ kind: "error", text: `Could not ${what}: ${(e as Error)?.message ?? String(e)}` });
			return null;
		}
	}
}
