import type { AppController, CoverTarget, Running } from "../../app/appLife";
import type { LoadedSettings, ProjectSettings } from "../../app/settings";
import { bookBackstagePath, seriesBackstagePath } from "../../core/paths";
import type { EditorHost } from "../editor/editorHost";
import { AppModel, type Face, type Nav } from "../model";
import { SIDES } from "../sides";
import type { SampleProject } from "./sampleProject";

type LibrarySlot = "codex" | "archive";
type Place = Pick<Nav, "book" | "chapter">;

/**
 * The theme mode's own model (Brief 25, decisions 183 and 188; Brief 27 for the library side): the real `AppModel` over the sample project, so both sides'
 * own components (the navigator, the Codex list, the stats, the library's four tabs) draw it unchanged. It never starts the watcher, settings sync, backups, fingerprints,
 * history or session recording: there is no controller behind it, only a stand-in that does nothing and keeps a list of what was asked.
 * Every action that would change something is made to do nothing here, at the action layer; the project underneath does nothing on a write,
 * and its store still throws if anything gets past (`SampleProject.store.refused` lists what did).
 */
export class SandboxModel extends AppModel {
	/** The sample Codex entry open in the context panel, or null. */
	notePath: string | null = null;
	/** The entry open in the centre on the library side's Codex and Archive tabs. */
	private readonly librarySlots: Record<LibrarySlot, string | null> = { codex: null, archive: null };
	/** What was chosen on the library side, kept while the storytelling side shows the specimen's own chapter. */
	private libraryPlace: Place;
	/** Calls the stand-in controller was asked to make (a test reads it: nothing should be there). */
	readonly asked: string[];

	constructor(
		readonly sample: SampleProject,
		/** The sandbox's own working copy of the project's settings: what the components read, live. */
		readonly values: ProjectSettings,
		real: AppModel,
	) {
		const asked: string[] = [];
		const settings = { values, sources: {}, formatVersion: 1, readOnly: false } as unknown as LoadedSettings;
		const running = { root: "sample", opened: { project: sample.project }, backend: {}, settings, machineState: { selectedNovel: null, selectedObject: null, collapsedCodexFolderIds: [] }, timings: {}, readOnlyReason: undefined, sessions: undefined } as unknown as Running;
		const controller = new Proxy({ running, registerCloseCommit: () => undefined, readCover: (target: CoverTarget, name: string) => sample.store.readBinary(`${target.kind === "series" ? seriesBackstagePath() : bookBackstagePath(target.code)}/${name}`) } as Record<string, unknown>, {
			get(target, prop: string) {
				if (prop in target) return target[prop];
				return (...args: unknown[]) => {
					asked.push(`${prop}(${args.length})`);
					return Promise.resolve(undefined);
				};
			},
			set(target, prop: string, value) {
				target[prop] = value;
				return true;
			},
		}) as unknown as AppController;
		super(controller);
		this.asked = asked;
		// Notices go to the real window's stack, so a sample notice shows in its real place; the sandbox has no stack of its own.
		Object.defineProperty(this, "notices", { value: real.notices });
		this.nav.face = "storytelling";
		this.nav.book = sample.book;
		this.nav.chapter = sample.chapter;
		this.nav.statsCount = "day";
		this.libraryPlace = { book: sample.book, chapter: sample.chapter };
		const self = this;
		// Only what the two sides' components ask of the editors: which entry is open where, and a chapter's text to read.
		const isLibrary = (slot: string): slot is LibrarySlot => slot === "codex" || slot === "archive";
		this.editors = {
			pathIn: (slot: string) => (slot === "lore" ? self.notePath : isLibrary(slot) ? self.librarySlots[slot] : null),
			where: () => null,
			open: async (slot: string, path: string) => {
				if (isLibrary(slot)) self.showIn(slot, path);
				else if (slot === "lore") ((self.notePath = path), self.touch("nav", "codex"));
			},
			close: async (slot: string) => {
				if (isLibrary(slot)) self.showIn(slot, null);
				else if (slot === "lore") self.closeNote();
			},
			find: () => false,
			undo: () => false,
			redo: () => false,
			placeCaret: () => undefined,
			watchText: (path: string, watcher: { reset(text: string | null): void }) => {
				let wanted = true;
				void sample.project.readText(path).then((text) => wanted && watcher.reset(text));
				return () => void (wanted = false);
			},
			liveText: () => null,
		} as unknown as EditorHost;
	}

	private showIn(slot: LibrarySlot, path: string | null): void {
		if (path && (this.nav.face !== "storyforge" || this.nav.forgeTab !== slot)) this.openLibraryTab(slot); // a link in a field, or Show in Codex Tab
		this.librarySlots[slot] = path;
		this.touch("nav", "codex", "archive");
	}

	/** Clicking an entry opens it in the right panel; clicking it again closes it (§2.3). */
	override async toggleLore(path: string): Promise<void> {
		const same = (a: string, b: string): boolean => (this.sample.project.entry(a)?.path ?? a) === (this.sample.project.entry(b)?.path ?? b);
		this.notePath = this.notePath && same(this.notePath, path) ? null : path;
		this.touch("nav", "codex");
	}

	closeNote(): void {
		this.notePath = null;
		this.touch("nav", "codex");
	}

	/** The panel widths start as the real window's (a copy: the sandbox's changes are its own until Apply). */
	copyWidthsFrom(real: AppModel): void {
		const n = this.nav, r = real.nav;
		n.storyWidth = r.storyWidth;
		n.libraryWidth = r.libraryWidth;
		n.loreWidth = r.loreWidth;
		n.viewWidths = structuredClone(r.viewWidths);
		n.widthUnit = r.widthUnit;
		n.widthsLinked = r.widthsLinked;
		n.linkedViews = structuredClone(r.linkedViews);
	}

	/** The widths as one string, to tell whether any has changed. */
	widthsKey(): string {
		const n = this.nav;
		return JSON.stringify([n.viewWidths, n.widthUnit, n.widthsLinked, n.linkedViews]);
	}

	/** Nothing in the specimen is saved, so nothing is remembered about where you were or which count shows after it (it still steps, in memory). */
	override persistSoon(): void {}

	/**
	 * Flips the specimen, never the real window (Brief 27 §2). The storytelling side always shows the specimen's own chapter; the library side comes back to
	 * whatever was chosen there.
	 */
	override showSide(side: Face): void {
		const to: Face = SIDES[side].writing ? "storytelling" : "storyforge";
		const nav = this.nav;
		if (nav.face === to) return;
		let place = this.libraryPlace;
		if (to === "storytelling") {
			this.libraryPlace = { book: nav.book, chapter: nav.chapter };
			place = { book: this.sample.book, chapter: this.sample.chapter };
		}
		nav.book = place.book;
		nav.chapter = place.chapter;
		nav.centreView = to === "storyforge" ? "overview" : "chapter";
		nav.face = to;
		this.touch("nav", "face", "stats");
	}

	// On the storytelling side choosing a chapter changes nothing (§2.4), and a novel can't be told from here. On the library side choosing works.
	override async openChapter(): Promise<void> {}
	override async addNextChapter(): Promise<void> {}
	override async switchNovel(): Promise<void> {}
	override async writeNovel(): Promise<void> {}

	// Everything that would change the project stops here, at the action layer (Brief 27 §2): the lists' and menus' own route, and the covers.
	override async guard<T>(): Promise<T | null> {
		return null;
	}
	override async chooseCover(): Promise<void> {}
	override async removeCover(): Promise<void> {}
}
