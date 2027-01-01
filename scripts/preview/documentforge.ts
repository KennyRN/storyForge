/**
 * documentForge's browser preview (development only; 127.0.0.1 only; never in a release build). It gives the page the shell's commands,
 * answered by the real Rust disk code (sf-bridge) over temporary folders of made-up documents. The picker is scripted and there is no
 * watcher: a test that changes a file also emits "watch-batch".
 */
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import type { Plugin } from "vite";
import { buildBridge, RustBridge } from "../../test/helpers/rustBridge";
import { SAMPLE_FOLDER } from "./documentforgeSample";

async function bodyOf(req: IncomingMessage): Promise<Record<string, unknown>> {
	let text = "";
	for await (const chunk of req) text += chunk;
	return JSON.parse(text || "{}");
}

const fail = (message: string): never => {
	throw { code: "UNKNOWN", message };
};

export function documentForgePreview(): Plugin {
	const base = mkdtempSync(path.join(os.tmpdir(), "df-preview-"));
	const views = new Map<string, string>();
	let recent: string[] = [];
	let picks: (string | null)[] = [];
	let chosen: string | null = null;
	/** As the shell's (src-tauri/fs/src/notebooks.rs, favourites.rs). */
	let open: { id: number; root: string; bridge: RustBridge }[] = [];
	let last: string[] | null = null;
	let favourites: { root: string; name: string | null }[] = [];
	let counter = 0;
	let lastId = 0;

	const makeFolder = (name: string, files: Record<string, string>): string => {
		const root = path.join(base, String(++counter), name);
		mkdirSync(root, { recursive: true });
		for (const [rel, text] of Object.entries(files)) {
			mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
			writeFileSync(path.join(root, rel), text);
		}
		return root;
	};
	const describe = (root: string) => ({ root, name: path.basename(root), place: root.replace(base, "~") });
	const choose = (root: string | null | undefined, replace: unknown) => {
		for (const o of open) if (root && o.id !== replace && `${root}/`.startsWith(`${o.root}/`)) throw { code: "FORBIDDEN", message: o.root === root ? "it is open already" : `it is inside ${path.basename(o.root)}, which is open` };
		chosen = root ?? null;
		return chosen === null ? null : describe(chosen);
	};
	const start = async (root: string, replace: unknown) => {
		const bridge = await RustBridge.openFolder(root);
		const now = { id: ++lastId, root, bridge };
		const at = open.findIndex((o) => o.id === replace);
		if (at >= 0) open.splice(at, 1, now)[0].bridge.close();
		else open.push(now);
		return { ...describe(root), notebook: now.id, watching: true };
	};
	const closeAll = (): void => {
		for (const o of open.splice(0)) o.bridge.close();
	};
	const showFavourites = () => favourites.map((p) => ({ name: p.name ?? path.basename(p.root), folder: path.basename(p.root), place: p.root.replace(base, "~"), notebook: open.find((o) => o.root === p.root)?.id ?? null }));
	const addFavourite = (root: string) => {
		if (!favourites.some((p) => p.root === root)) favourites.push({ root, name: null });
		return showFavourites();
	};

	async function shell(cmd: string, args: Record<string, unknown>): Promise<unknown> {
		switch (cmd) {
			case "pick_folder":
				return choose(picks.shift(), args.replace);
			case "pick_recent":
				return choose(recent[args.index as number], args.replace);
			case "pick_favourite":
				return choose(favourites[args.index as number]?.root, args.replace);
			case "use_folder": {
				if (chosen === null) throw { code: "UNKNOWN", message: "no folder was chosen" };
				const root = chosen;
				chosen = null;
				const info = await start(root, args.replace);
				recent = [root, ...recent.filter((r) => r !== root)];
				last = open.map((o) => o.root);
				return info;
			}
			case "reopen_folders": {
				closeAll();
				const answer = { opened: [] as unknown[], failed: [] as string[] };
				for (const root of last ?? recent.slice(0, 1)) await start(root, null).then((i) => answer.opened.push(i), () => answer.failed.push(path.basename(root)));
				return answer;
			}
			case "close_folder":
				open.find((o) => o.id === args.notebook)?.bridge.close();
				open = open.filter((o) => o.id !== args.notebook);
				last = open.map((o) => o.root);
				return null;
			case "favourite_list":
				return showFavourites();
			case "favourite_notebook":
				return addFavourite(open.find((o) => o.id === args.notebook)!.root);
			case "favourite_folder": {
				const root = picks.shift();
				return root ? addFavourite(root) : null;
			}
			case "unfavourite_notebook":
				favourites.splice(args.index as number, 1);
				return showFavourites();
			case "rename_favourite": {
				const p = favourites[args.index as number];
				const name = String(args.name).trim();
				p.name = name && name !== path.basename(p.root) ? name : null;
				return showFavourites();
			}
			case "view_get":
				return views.get(String(args.key)) ?? null;
			case "view_set":
				return void views.set(String(args.key), String(args.text));
			case "open_web_link":
			case "reveal_document":
			case "quit_ready":
				return null;
			default:
				return (open.find((o) => o.id === args.notebook) ?? fail("that notebook isn't open")).bridge.invoke(cmd, { args: args.args });
		}
	}

	/** What a test does to the folders, as another program or the picker would. */
	function test(action: string, body: Record<string, unknown>): unknown {
		/** `in`: the name of an open folder; else the first. */
		const root = (): string => (body.in ? open.find((o) => path.basename(o.root) === body.in)?.root : open[0]?.root) ?? recent[0];
		const at = (rel: unknown): string => path.join(root(), String(rel));
		switch (action) {
			case "reset": {
				closeAll();
				last = null;
				favourites = [];
				views.clear();
				picks = [];
				recent = body.start === true ? [] : [makeFolder(String(body.name ?? "Allotment"), (body.files as Record<string, string>) ?? SAMPLE_FOLDER)];
				return null;
			}
			case "pick":
				return void picks.push(body.files ? makeFolder(String(body.name), body.files as Record<string, string>) : null);
			case "lose": // the folder goes, as an unplugged disk does
				return renameSync(root(), `${root()} gone`);
			case "id":
				return open.find((o) => o.root === root())?.id;
			case "write":
				mkdirSync(path.dirname(at(body.path)), { recursive: true });
				return writeFileSync(at(body.path), body.base64 ? Buffer.from(String(body.base64), "base64") : String(body.text));
			case "remove":
				return rmSync(at(body.path), { recursive: true });
			case "move":
				return renameSync(at(body.path), at(body.to));
			case "read":
				return readFileSync(at(body.path), "utf8");
			default:
				throw new Error(`unknown action ${action}`);
		}
	}

	return {
		name: "documentforge-preview",
		apply: "serve",
		configureServer(server) {
			if (!buildBridge()) throw new Error("The preview needs the Rust bridge: install Rust.");
			test("reset", {});
			server.httpServer?.on("close", () => {
				closeAll();
				rmSync(base, { recursive: true, force: true });
			});
			server.middlewares.use(async (req, res, next) => {
				const url = req.url ?? "";
				if (req.method !== "POST" || !(url === "/__host" || url.startsWith("/__test/"))) return next();
				const answer = (value: unknown): void => void res.setHeader("content-type", "application/json").end(JSON.stringify(value));
				try {
					const body = await bodyOf(req);
					answer({ ok: (url === "/__host" ? await shell(String(body.cmd), (body.args as Record<string, unknown>) ?? {}) : test(url.slice("/__test/".length), body)) ?? null });
				} catch (e) {
					answer({ err: e instanceof Error ? { code: "UNKNOWN", message: e.message } : e });
				}
			});
		},
	};
}
