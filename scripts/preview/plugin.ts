/**
 * The browser preview's development server (docs/interface.md §8). DEVELOPMENT ONLY: it is a Vite plugin
 * loaded by vite.preview.config.ts, listens on 127.0.0.1 only, and is not part of the app bundle or any
 * release build. It gives the page the same commands the Tauri window has, answered by the real Rust
 * file code (sf-bridge) over a temporary copy of a synthetic fixture, with the window-only commands
 * (the picker, the watcher, quitting) scripted as in the tests' FakeHost.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { FakeHost } from "../../test/helpers/fakeHost";
import { available, buildBridge, buildChecker } from "../../test/helpers/rustBridge";

const repo = fileURLToPath(new URL("../..", import.meta.url));

export type PickMode = "project" | "cancel" | "empty";
export interface ResetOptions {
	/** A folder under test/fixtures: "series" (default) or "empty". */
	fixture?: string;
	/** Put the copy in the recent list. Default true. */
	recent?: boolean;
	/** The next folder picker returns the copy (read-only if asked), an empty folder, or cancels. */
	pick?: PickMode;
	readOnly?: boolean;
}

function readBody(req: IncomingMessage): Promise<unknown> {
	return new Promise((resolve, reject) => {
		let data = "";
		req.on("data", (c) => (data += c));
		req.on("end", () => {
			try {
				resolve(data ? JSON.parse(data) : {});
			} catch (e) {
				reject(e);
			}
		});
	});
}

function send(res: ServerResponse, status: number, body: unknown): void {
	res.statusCode = status;
	res.setHeader("content-type", "application/json");
	res.end(JSON.stringify(body ?? null));
}

export function previewHostPlugin(): Plugin {
	const host = new FakeHost();
	const base = mkdtempSync(path.join(os.tmpdir(), "sf-preview-"));
	let counter = 0;
	let projectRoot: string | null = null;
	let pickMode: PickMode = "cancel";
	let pickReadOnly = false;
	/** The image the next cover picker will "choose" (the preview has no native open panel); null cancels it. */
	let pendingCover: string | null = null;
	const copies: string[] = [];
	// The preview's "home folder" is its own temporary folder, so the cards' paths show a `~` there, as they do under a real home.
	host.home = base;

	const freshCopy = (fixture: string): string => {
		const dest = path.join(base, `${fixture}-${++counter}`, "storyForge test vault");
		mkdirSync(path.dirname(dest), { recursive: true });
		cpSync(path.join(repo, "test/fixtures", fixture), dest, { recursive: true });
		copies.push(dest);
		return dest;
	};

	const reset = (o: ResetOptions = {}): { root: string } => {
		host.close();
		host.overrides.delete("peek_recent"); // a hung peek and the call count belong to one test
		host.calls = [];
		host.machine.clear();
		host.current = null;
		host.quit = false;
		host.ideasRoot = host.nextIdeasPick = null;
		const root = freshCopy(o.fixture ?? "series");
		projectRoot = root;
		host.recent = o.recent === false ? [] : [root];
		pickMode = o.pick ?? "project";
		pickReadOnly = o.readOnly ?? false;
		return { root };
	};

	const armPick = (): void => {
		if (pickMode === "cancel") host.nextPick = null;
		else if (pickMode === "empty") host.nextPick = { root: freshCopy("empty"), readOnly: false };
		else if (projectRoot) host.nextPick = { root: projectRoot, readOnly: pickReadOnly };
	};

	return {
		name: "storyforge-preview-host",
		apply: "serve",
		configureServer(server) {
			if (!available() && !buildBridge()) throw new Error("The preview needs the Rust bridge: install Rust and run `cargo build -p storyforge-fs --bin sf-bridge` in src-tauri.");
			if (!buildChecker()) console.warn("The preview has no checking helper (storyforge-checker), so the editing side's Spelling, Grammar, Tenses and Passive sentences will say so.");
			reset({ pick: "cancel" });
			server.httpServer?.on("close", () => {
				host.close();
				host.checker.close();
				rmSync(base, { recursive: true, force: true });
			});
			server.middlewares.use(async (req, res, next) => {
				const url = req.url ?? "";
				if (req.method !== "POST" || !(url.startsWith("/__host/") || url.startsWith("/__preview/"))) return next();
				try {
					const body = (await readBody(req)) as Record<string, unknown>;
					switch (url) {
						case "/__host/invoke": {
							const cmd = String(body.cmd);
							if (cmd === "pick_project") armPick();
							if (cmd === "pick_cover") {
								const source = pendingCover;
								pendingCover = null;
								if (!source) return send(res, 200, { ok: null });
								const target = (body.payload as { target?: unknown } | undefined)?.target;
								try {
									return send(res, 200, { ok: await host.invoke(cmd, { args: { target, source } } as Record<string, unknown>) });
								} catch (e) {
									return send(res, 200, { err: e instanceof Error ? { code: "UNKNOWN", message: e.message } : e });
								}
							}
							try {
								return send(res, 200, { ok: await host.invoke(cmd, body.payload as Record<string, unknown> | undefined) });
							} catch (e) {
								return send(res, 200, { err: e instanceof Error ? { code: "UNKNOWN", message: e.message } : e });
							}
						}
						case "/__preview/reset":
							return send(res, 200, reset(body as ResetOptions));
						case "/__preview/pick":
							pickMode = (body.mode as PickMode) ?? "project";
							return send(res, 200, null);
						case "/__preview/cover": {
							// Arms the next cover picker with these bytes (base64); null cancels it.
							if (body.base64 == null) pendingCover = null;
							else {
								pendingCover = path.join(base, `cover-source-${++counter}.bin`);
								writeFileSync(pendingCover, Buffer.from(String(body.base64), "base64"));
							}
							return send(res, 200, null);
						}
						// These two change the file only. The preview has no watcher, so the window never hears of it unless the test also
						// emits "watch-batch" (AGENTS.md, "Outside edits in the preview"); the built app reloads such edits in about 0.4 s.
						case "/__preview/touch": {
							const root = host.current?.root ?? projectRoot;
							if (!root) throw new Error("no project");
							const target = path.join(root, String(body.path));
							mkdirSync(path.dirname(target), { recursive: true });
							writeFileSync(target, String(body.text));
							return send(res, 200, null);
						}
						case "/__preview/rename": {
							const root = host.current?.root ?? projectRoot;
							if (!root) throw new Error("no project");
							const to = path.join(root, String(body.to));
							mkdirSync(path.dirname(to), { recursive: true });
							renameSync(path.join(root, String(body.from)), to);
							return send(res, 200, null);
						}
						case "/__preview/read": {
							const root = host.current?.root ?? projectRoot;
							if (!root) throw new Error("no project");
							return send(res, 200, readFileSync(path.join(root, String(body.path)), "utf8"));
						}
						case "/__preview/read-base64": {
							const root = host.current?.root ?? projectRoot;
							if (!root) throw new Error("no project");
							return send(res, 200, readFileSync(path.join(root, String(body.path))).toString("base64"));
						}
						// The recent list for the start screen's cards: copies of fixtures (with files written or removed), and folders that are gone.
						case "/__preview/recent": {
							const entries = (body.entries as { fixture?: string; missing?: boolean; files?: Record<string, string>; binary?: Record<string, string>; remove?: string[]; folder?: string }[]) ?? [];
							const paths = entries.map((e) => {
								if (e.missing) return path.join(base, `gone-${++counter}`, e.folder ?? "Gone Project");
								const dest = freshCopy(e.fixture ?? "series");
								const named = e.folder ? path.join(path.dirname(dest), e.folder) : dest;
								if (named !== dest) renameSync(dest, named);
								for (const [rel, text] of Object.entries(e.files ?? {})) {
									mkdirSync(path.dirname(path.join(named, rel)), { recursive: true });
									writeFileSync(path.join(named, rel), text);
								}
								for (const [rel, b64] of Object.entries(e.binary ?? {})) writeFileSync(path.join(named, rel), Buffer.from(b64, "base64"));
								for (const rel of e.remove ?? []) rmSync(path.join(named, rel), { force: true });
								return named;
							});
							host.recent = paths;
							return send(res, 200, paths);
						}
						case "/__preview/recent-state":
							return send(res, 200, { recent: host.recent, names: host.recentNames, peekBookCalls: host.calls.filter((c) => c === "peek_recent_book").length });
						// A peek that never answers, as one on an offline network drive would not (nothing else may wait for it).
						case "/__preview/hang-peeks":
							if (body.on) host.overrides.set("peek_recent", () => new Promise(() => undefined));
							else host.overrides.delete("peek_recent");
							return send(res, 200, null);
						// A folder of ideas with these files ("Folder/Idea.md" to text), set as the location or handed over by the next picker.
						case "/__preview/ideas": {
							const dest = path.join(base, `ideas-${++counter}`, String(body.folder ?? "Ideas"));
							mkdirSync(dest, { recursive: true });
							for (const [rel, text] of Object.entries((body.files as Record<string, string>) ?? {})) {
								mkdirSync(path.dirname(path.join(dest, rel)), { recursive: true });
								if (!rel.endsWith("/")) writeFileSync(path.join(dest, rel), text);
								else mkdirSync(path.join(dest, rel), { recursive: true });
							}
							if (body.pick) host.nextIdeasPick = dest;
							else host.ideasRoot = dest;
							return send(res, 200, dest);
						}
						case "/__preview/ideas-file": {
							const target = path.join(String(host.ideasRoot), String(body.path));
							if (body.text !== undefined) writeFileSync(target, String(body.text));
							return send(res, 200, existsSync(target) ? readFileSync(target, "utf8") : null);
						}
						case "/__preview/root":
							return send(res, 200, host.current?.root ?? projectRoot);
						default:
							return send(res, 404, { err: "unknown preview endpoint" });
					}
				} catch (e) {
					send(res, 500, { err: String(e) });
				}
			});
		},
	};
}
