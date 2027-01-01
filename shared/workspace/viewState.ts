/** How the window was arranged for a folder: kept on this computer by the shell, never in the folder. */
import type { Invoke } from "../folder/folderBackend";
import type { Widths } from "./layout";

export interface ViewState {
	widths?: Widths;
	main?: string | null;
	secondary?: string | null;
	expanded?: string[];
}

const isWidth = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** Reads what was stored, leaving out anything that isn't what it should be. */
export function parseViewState(text: unknown): ViewState {
	let v: Record<string, unknown>;
	try {
		v = JSON.parse(String(text)) as Record<string, unknown>;
	} catch {
		return {};
	}
	if (typeof v !== "object" || v === null) return {};
	const w = v.widths as Partial<Widths> | undefined;
	return {
		...(isWidth(w?.tree) && isWidth(w?.secondary) ? { widths: { tree: w!.tree!, secondary: w!.secondary! } } : {}),
		...(typeof v.main === "string" ? { main: v.main } : {}),
		...(typeof v.secondary === "string" ? { secondary: v.secondary } : {}),
		...(Array.isArray(v.expanded) ? { expanded: v.expanded.filter((x): x is string => typeof x === "string") } : {}),
	};
}

/** The shell stores it under a hash of the folder's path. */
export async function viewKey(root: string): Promise<string> {
	const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(root));
	return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Failing to read or keep it is never worth a message: the window just opens in its usual arrangement. */
export const loadView = async (invoke: Invoke, key: string): Promise<ViewState> => parseViewState(await invoke("view_get", { key }).catch(() => null));
export const saveView = async (invoke: Invoke, key: string, view: ViewState): Promise<void> => void (await invoke("view_set", { key, text: JSON.stringify(view) }).catch(() => undefined));
