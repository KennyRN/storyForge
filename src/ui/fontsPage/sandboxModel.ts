import type { AppController, CoverTarget, Running } from "../../app/appLife";
import type { LoadedSettings, ProjectSettings } from "../../app/settings";
import { bookBackstagePath, seriesBackstagePath } from "../../core/paths";
import type { EditorHost } from "../editor/editorHost";
import { AppModel } from "../model";
import type { SampleProject } from "./sampleProject";

/**
 * The Fonts page's own model: the real `AppModel` over the sample project, so the storytelling side's own components (the navigator, the Codex list, the stats) draw it
 * unchanged. It never starts the watcher, settings sync, backups, fingerprints, history or session recording: there is no controller behind it, only a stand-in that does
 * nothing and keeps a list of what was asked. Every action that would change something, or go to another side, is made to do nothing here, at the action layer; the project
 * underneath does nothing on a write, and its store still throws if anything gets past (`SampleProject.store.refused` lists what did).
 */
export class SandboxModel extends AppModel {
	/** The sample Codex entry open in the context panel, or null. */
	notePath: string | null = null;
	/** Calls the stand-in controller was asked to make (a test reads it: nothing should be there). */
	readonly asked: string[];

	constructor(
		readonly sample: SampleProject,
		/** The page's own working copy of the project's settings: what the components read, live. */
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
		// Notices go to the real window's stack; the sample has none of its own.
		Object.defineProperty(this, "notices", { value: real.notices });
		this.nav.face = "storytelling";
		this.nav.book = sample.book;
		this.nav.chapter = sample.chapter;
		this.nav.statsCount = "day";
		this.showHistory = () => undefined;
		const self = this;
		// Only what the side's components ask of the editors: which entry is open, and a chapter's text to read.
		this.editors = {
			pathIn: (slot: string) => (slot === "lore" ? self.notePath : null),
			where: () => null,
			open: async (slot: string, path: string) => {
				if (slot === "lore") ((self.notePath = path), self.touch("nav", "codex"));
			},
			close: async (slot: string) => {
				if (slot === "lore") ((self.notePath = null), self.touch("nav", "codex"));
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

	/** Clicking an entry opens it in the right panel; clicking it again closes it. */
	override async toggleLore(path: string): Promise<void> {
		const same = (a: string, b: string): boolean => (this.sample.project.entry(a)?.path ?? a) === (this.sample.project.entry(b)?.path ?? b);
		this.notePath = this.notePath && same(this.notePath, path) ? null : path;
		this.touch("nav", "codex");
	}

	/** The panels are as wide as the real window's. */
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

	/** Nothing in the sample is saved, so nothing is remembered about which count shows after it (it still steps, in memory). */
	override persistSoon(): void {}

	// The page is the storytelling side and nothing else, always at the sample's own chapter.
	override showSide(): void {}
	override openLibraryTab(): void {}
	override async openChapter(): Promise<void> {}
	override async addNextChapter(): Promise<void> {}
	override async switchNovel(): Promise<void> {}
	override async writeNovel(): Promise<void> {}

	// Everything that would change the project stops here, at the action layer : the lists' and menus' own route, and the covers.
	override async guard<T>(): Promise<T | null> {
		return null;
	}
	override async chooseCover(): Promise<void> {}
	override async removeCover(): Promise<void> {}
}
