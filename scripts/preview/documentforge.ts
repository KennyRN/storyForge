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

export function documentForgePreview(): Plugin {
	const base = mkdtempSync(path.join(os.tmpdir(), "df-preview-"));
	const views = new Map<string, string>();
	let recent: string[] = [];
	let picks: (string | null)[] = [];
	let chosen: string | null = null;
	let open: { root: string; bridge: RustBridge } | null = null;
	let counter = 0;

	const makeFolder = (name: string, files: Record<string, string>): string => {
		const root = path.join(base, String(++counter), name);
		mkdirSync(root, { recursive: true });
		for (const [rel, text] of Object.entries(files)) {
			mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
			writeFileSync(path.join(root, rel), text);
		}
		return root;
	};
	const describe = (root: string) => ({ root, name: path.basename(root) });
	const choose = (root: string | null | undefined) => ((chosen = root ?? null), chosen === null ? null : describe(chosen));

	async function shell(cmd: string, args: Record<string, unknown>): Promise<unknown> {
		switch (cmd) {
			case "pick_folder":
				return choose(picks.shift());
			case "pick_recent":
				return choose(recent[args.index as number]);
			case "use_folder": {
				if (chosen === null) throw { code: "UNKNOWN", message: "no folder was chosen" };
				const root = chosen;
				chosen = null;
				const bridge = await RustBridge.openFolder(root);
				open?.bridge.close();
				open = { root, bridge };
				recent = [root, ...recent.filter((r) => r !== root)];
				return { ...describe(root), watching: true };
			}
			case "view_get":
				return views.get(String(args.key)) ?? null;
			case "view_set":
				return void views.set(String(args.key), String(args.text));
			case "reveal_document":
			case "quit_ready":
				return null;
			default:
				if (!open) throw { code: "UNKNOWN", message: "no folder is open" };
				return open.bridge.invoke(cmd, args);
		}
	}

	/** What a test does to the folders, as another program or the picker would. */
	function test(action: string, body: Record<string, unknown>): unknown {
		const at = (rel: unknown): string => path.join(open?.root ?? recent[0], String(rel));
		switch (action) {
			case "reset": {
				open?.bridge.close();
				open = null;
				views.clear();
				picks = [];
				recent = body.start === true ? [] : [makeFolder(String(body.name ?? "Allotment"), (body.files as Record<string, string>) ?? SAMPLE_FOLDER)];
				return null;
			}
			case "pick":
				return void picks.push(body.files ? makeFolder(String(body.name), body.files as Record<string, string>) : null);
			case "write":
				mkdirSync(path.dirname(at(body.path)), { recursive: true });
				return writeFileSync(at(body.path), String(body.text));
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
				open?.bridge.close();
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
