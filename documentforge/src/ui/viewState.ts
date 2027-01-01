/** How the window, and each notebook in it, was arranged: kept on this computer by the shell, never in the folders. */
import type { Invoke } from "../folderBackend";
import type { Widths } from "./layout";

/** The window's own: the side panels' widths, how the notebooks share the left one, and typewriter scrolling. */
export interface WindowView {
	widths?: Widths;
	heights?: number[];
	typewriter?: boolean;
}

/** A notebook's: which of its documents were open where, and its open folders. */
export interface ViewState {
	main?: string | null;
	secondary?: string | null;
	expanded?: string[];
	/** Folders made in documentForge, which show while they are empty. */
	kept?: string[];
	/** What was dragged to the top of its list, in order. */
	home?: string[];
	/** And the order of what is in each folder there, by the folder. */
	orders?: Record<string, string[]>;
	/** Kept in the left panel, and only its name showing. Both are of use at the next start alone: a notebook opened by hand is neither. */
	pinned?: boolean;
	collapsed?: boolean;
}

const isWidth = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

function stored(text: unknown): Record<string, unknown> {
	try {
		const v = JSON.parse(String(text)) as Record<string, unknown>;
		return typeof v === "object" && v !== null ? v : {};
	} catch {
		return {};
	}
}

/** Both read what was stored, leaving out anything that isn't what it should be. */
export function parseWindowView(text: unknown): WindowView {
	const v = stored(text);
	const w = v.widths as Partial<Widths> | undefined;
	return {
		...(isWidth(w?.tree) && isWidth(w?.secondary) ? { widths: { tree: w!.tree!, secondary: w!.secondary! } } : {}),
		...(Array.isArray(v.heights) && v.heights.every((h) => isWidth(h) && h > 0) ? { heights: v.heights as number[] } : {}),
		...(v.typewriter === true ? { typewriter: true } : {}),
	};
}
export function parseViewState(text: unknown): ViewState {
	const v = stored(text);
	const isList = (x: unknown): x is string[] => Array.isArray(x) && x.every((p) => typeof p === "string");
	const orders = typeof v.orders === "object" && v.orders !== null ? Object.entries(v.orders).filter((o): o is [string, string[]] => isList(o[1])) : [];
	const list = (key: "expanded" | "kept" | "home"): Partial<ViewState> => (Array.isArray(v[key]) ? { [key]: v[key].filter((x): x is string => typeof x === "string") } : {});
	return {
		...(typeof v.main === "string" ? { main: v.main } : {}),
		...(typeof v.secondary === "string" ? { secondary: v.secondary } : {}),
		...list("expanded"),
		...list("kept"),
		...list("home"),
		...(orders.length ? { orders: Object.fromEntries(orders) } : {}),
		...(v.pinned === true ? { pinned: true } : {}),
		...(v.collapsed === true ? { collapsed: true } : {}),
	};
}

/** What the window's own arrangement is stored under, where a notebook's has its path. */
export const WINDOW_VIEW = "documentForge's window";

/** The shell stores it under a hash of the folder's path. */
export async function viewKey(root: string): Promise<string> {
	const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(root));
	return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Failing to read or keep it is never worth a message: the window just opens in its usual arrangement. */
export const loadView = async <T>(invoke: Invoke, key: string, parse: (text: unknown) => T): Promise<T> => parse(await invoke("view_get", { key }).catch(() => null));
export const saveView = async (invoke: Invoke, key: string, view: ViewState | WindowView): Promise<void> => void (await invoke("view_set", { key, text: JSON.stringify(view) }).catch(() => undefined));
