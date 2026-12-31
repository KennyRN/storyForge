/** The window in a browser, over the real disk code (scripts/preview/documentforge.ts). Development only. */
import { type Host, startApp } from "../ui/app";

export interface PreviewApi {
	/** Fires a window event as the shell would: "menu", "watch-batch", "close-requested". */
	emit(event: string, payload?: unknown): void;
	/** Every command the window sent, oldest first. */
	calls: { cmd: string; args?: Record<string, unknown> }[];
}

async function post(url: string, body: unknown): Promise<unknown> {
	const res = await fetch(url, { method: "POST", body: JSON.stringify(body) });
	return res.json();
}

const handlers = new Map<string, ((payload: unknown) => void)[]>();
const api: PreviewApi = { emit: (event, payload) => handlers.get(event)?.forEach((h) => h(payload)), calls: [] };
const host: Host = {
	invoke: async (cmd, args) => {
		api.calls.push({ cmd, args });
		const answer = (await post("/__host", { cmd, args })) as { ok?: unknown; err?: unknown };
		if (answer.err !== undefined) throw answer.err;
		return answer.ok;
	},
	listen: async (event, handler) => void handlers.set(event, [...(handlers.get(event) ?? []), handler]),
};
(window as unknown as { preview: PreviewApi }).preview = api;
void startApp(host, document.getElementById("app") as HTMLElement);
