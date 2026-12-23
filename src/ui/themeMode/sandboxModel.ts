import type { AppController, Running } from "../../app/appLife";
import type { LoadedSettings, ProjectSettings } from "../../app/settings";
import type { EditorHost } from "../editor/editorHost";
import { AppModel } from "../model";
import type { SampleProject } from "./sampleProject";

/**
 * The theme mode's own model (Brief 25, decisions 183 and 188): the real `AppModel` over the sample project, so the storytelling side's own
 * components (the navigator, the Codex list, the stats) draw it unchanged. It never starts the watcher, settings sync, backups, fingerprints,
 * history or session recording: there is no controller behind it, only a stand-in that does nothing and keeps a list of what was asked.
 * Every action that would change something is made to do nothing here, at the action layer; the project underneath does nothing on a write,
 * and its store still throws if anything gets past (`SampleProject.store.refused` lists what did).
 */
export class SandboxModel extends AppModel {
	/** The sample Codex entry open in the context panel, or null. */
	notePath: string | null = null;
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
		const controller = new Proxy({ running, registerCloseCommit: () => undefined } as Record<string, unknown>, {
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
		const self = this;
		// Only what the Codex list and its row highlight ask of the editors: which note is open here.
		this.editors = {
			pathIn: (slot: string) => (slot === "lore" ? self.notePath : null),
			close: async () => void self.closeNote(),
			open: async () => undefined,
			find: () => false,
			undo: () => false,
			redo: () => false,
			watchText: () => () => undefined,
			liveText: () => null,
		} as unknown as EditorHost;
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

	// Choosing a chapter changes nothing (§2.4), nothing flips sides, and there are no other novels or tabs.
	override async openChapter(): Promise<void> {}
	override async addNextChapter(): Promise<void> {}
	override async switchNovel(): Promise<void> {}
	override openLibraryTab(): void {}
	override flipFace(): void {}
	override showSide(): void {}
}
