import type { Host } from "../../app/appLife";

type Handler = (payload: unknown) => void;

export interface PreviewApi {
	/** Fires a window event as Rust would: "menu", "watch-batch", "close-requested". */
	emit(event: string, payload?: unknown): void;
	/** Paths the app asked to reveal in Finder (nothing is opened in the preview). */
	revealed: string[];
	/** Every menu-state command the app sent, newest last. */
	menuStates: Record<string, boolean>[];
	/** The ticks sent with each of them. */
	menuChecks: Record<string, boolean>[];
	/** The characters last given to Edit ▸ Special Characters. */
	menuCharacters: string[];
	reset(options?: { fixture?: string; recent?: boolean; pick?: "project" | "cancel" | "empty"; readOnly?: boolean }): Promise<{ root: string }>;
	pick(mode: "project" | "cancel" | "empty"): Promise<void>;
	/** Writes a file in the preview's temporary copy of the project, as another editor would. */
	touch(path: string, text: string): Promise<void>;
	/** Moves a file in the preview's temporary copy, as another program would (for changes made while the app was closed). */
	rename(from: string, to: string): Promise<void>;
	/** Arms the next cover picker with an image (base64), as the native open panel would hand it over; null cancels the panel. */
	armCover(base64: string | null): Promise<void>;
	/** Reads a file of the preview's project as base64. */
	readBase64(path: string): Promise<string>;
	read(path: string): Promise<string>;
	root(): Promise<string | null>;
	/** Sets the recent list (the start screen's cards) to fresh copies of fixtures, folders that are gone, and so on; returns their paths. */
	setRecent(entries: RecentEntry[]): Promise<string[]>;
	/** The recent list and the names the window gave the Open Recent menu, as the host holds them. */
	recentState(): Promise<{ recent: string[]; names: [string, string][]; peekBookCalls: number }>;
	/** Makes an ideas folder with these files (a name ending in "/" is an empty folder), as the location or for the next picker. Returns its path. */
	setIdeas(options: { files?: Record<string, string>; folder?: string; pick?: boolean }): Promise<string>;
	/** Reads a file of the ideas folder (null if it isn't there), or writes it first, as another program would. */
	ideasFile(path: string, text?: string): Promise<string | null>;
	/** Makes every `peek_recent` from now on never answer (an offline drive), or lets them answer again. */
	hangPeeks(on: boolean): Promise<void>;
}

/** One entry of the preview's recent list: a copy of a fixture (with files written or removed first), or a folder that is not there. */
export interface RecentEntry {
	fixture?: string;
	missing?: boolean;
	/** Files written into the copy before it is listed (project-relative path to text). */
	files?: Record<string, string>;
	/** Files written as bytes (base64), for images: the fixtures' own cover files are not real images. */
	binary?: Record<string, string>;
	/** Files removed from the copy. */
	remove?: string[];
	/** The folder's own name (default: the preview's usual one). */
	folder?: string;
}

async function post(url: string, body: unknown): Promise<unknown> {
	const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
	if (!res.ok) throw new Error(`preview server: ${res.status}`);
	return res.json();
}

/** The preview's host: commands go to the development server's real Rust bridge; events are local. */
export function createPreviewHost(): Host & { api: PreviewApi } {
	const handlers = new Map<string, Handler[]>();
	const api: PreviewApi = {
		emit: (event, payload) => {
			for (const h of handlers.get(event) ?? []) h(payload);
		},
		revealed: [],
		menuStates: [],
		menuChecks: [],
		menuCharacters: [],
		reset: (options) => post("/__preview/reset", options) as Promise<{ root: string }>,
		pick: async (mode) => void (await post("/__preview/pick", { mode })),
		touch: async (path, text) => void (await post("/__preview/touch", { path, text })),
		rename: async (from, to) => void (await post("/__preview/rename", { from, to })),
		armCover: async (base64) => void (await post("/__preview/cover", { base64 })),
		readBase64: (path) => post("/__preview/read-base64", { path }) as Promise<string>,
		read: (path) => post("/__preview/read", { path }) as Promise<string>,
		root: () => post("/__preview/root", {}) as Promise<string | null>,
		setRecent: (entries) => post("/__preview/recent", { entries }) as Promise<string[]>,
		recentState: () => post("/__preview/recent-state", {}) as Promise<{ recent: string[]; names: [string, string][]; peekBookCalls: number }>,
		setIdeas: (options) => post("/__preview/ideas", options) as Promise<string>,
		ideasFile: (path, text) => post("/__preview/ideas-file", { path, text }) as Promise<string | null>,
		hangPeeks: async (on) => void (await post("/__preview/hang-peeks", { on })),
	};
	return {
		api,
		async invoke(cmd, payload) {
			// Commands about the window itself are answered here, not by the file code.
			if (cmd === "reveal_in_finder" || cmd === "ideas_reveal") {
				api.revealed.push(String((payload as { path?: string } | undefined)?.path ?? ""));
				return null;
			}
			if (cmd === "set_special_characters") {
				api.menuCharacters = (payload as { characters?: string[] } | undefined)?.characters ?? [];
				return null;
			}
			if (cmd === "set_menu_state") {
				api.menuChecks.push((payload as { checked?: Record<string, boolean> } | undefined)?.checked ?? {});
				api.menuStates.push((payload as { enabled?: Record<string, boolean> } | undefined)?.enabled ?? {});
				return null;
			}
			const reply = (await post("/__host/invoke", { cmd, payload })) as { ok?: unknown; err?: unknown };
			if (reply.err !== undefined) throw reply.err;
			return reply.ok;
		},
		async listen(event, handler) {
			handlers.set(event, [...(handlers.get(event) ?? []), handler]);
			return () => handlers.set(event, (handlers.get(event) ?? []).filter((h) => h !== handler));
		},
	};
}
