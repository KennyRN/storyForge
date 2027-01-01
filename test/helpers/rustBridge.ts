/**
 * Drives the real Rust file-system code (`sf-bridge`, built from src-tauri/fs) from the TypeScript
 * tests, so the backend contract suite runs against the code the app runs. `available()` is false
 * where there is no Rust toolchain (the suite is then skipped).
 */
import { type ChildProcessWithoutNullStreams, execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type { Invoke } from "../../src/backends/tauri";

const repo = fileURLToPath(new URL("../..", import.meta.url));
const EXE = process.platform === "win32" ? ".exe" : "";
const bridgePath = path.join(repo, `src-tauri/target/debug/sf-bridge${EXE}`);

export function cargoPath(): string | null {
	for (const candidate of [path.join(os.homedir(), `.cargo/bin/cargo${EXE}`), "/usr/local/bin/cargo", "/opt/homebrew/bin/cargo"]) if (existsSync(candidate)) return candidate;
	try {
		// `where` on Windows, `which` elsewhere; the first line is the first match.
		return execFileSync(process.platform === "win32" ? "where" : "which", ["cargo"], { encoding: "utf8" }).split(/\r?\n/)[0].trim() || null;
	} catch {
		return null;
	}
}

export function available(): boolean {
	return existsSync(bridgePath);
}

export function buildBridge(): boolean {
	const cargo = cargoPath();
	if (!cargo) return false;
	execFileSync(cargo, ["build", "-p", "storyforge-fs", "--bin", "sf-bridge", "--quiet"], { cwd: path.join(repo, "src-tauri"), stdio: "inherit", env: { ...process.env, PATH: `${path.dirname(cargo)}${path.delimiter}${process.env.PATH ?? ""}` } });
	return existsSync(bridgePath);
}

const checkerPath = path.join(repo, `src-tauri/target/helper/storyforge-checker${EXE}`);

/** Builds the checking helper (docs/checker.md) for the preview. False where there is no Rust toolchain or it won't build: its tools then say so. */
export function buildChecker(): boolean {
	const cargo = cargoPath();
	if (!cargo) return existsSync(checkerPath);
	try {
		execFileSync(cargo, ["build", "-p", "storyforge-checker", "--profile", "helper", "--quiet"], { cwd: path.join(repo, "src-tauri"), stdio: "inherit", env: { ...process.env, PATH: `${path.dirname(cargo)}${path.delimiter}${process.env.PATH ?? ""}` } });
	} catch {
		return false;
	}
	return existsSync(checkerPath);
}

/** The real checking helper, spoken to as the app's Rust side does (`storyforge_fs::checker`): started when first asked. */
export class CheckerProcess {
	private child: ChildProcessWithoutNullStreams | null = null;
	private waiting: ((line: string) => void)[] = [];

	check(text: string, words: string[]): Promise<unknown> {
		if (!existsSync(checkerPath)) return Promise.reject({ code: "CHECKER", message: "the checking helper isn't built" });
		if (!this.child) {
			this.child = spawn(checkerPath, [], { stdio: ["pipe", "pipe", "pipe"] });
			let buffer = "";
			this.child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
				buffer += chunk;
				for (let nl = buffer.indexOf("\n"); nl >= 0; nl = buffer.indexOf("\n")) {
					this.waiting.shift()?.(buffer.slice(0, nl));
					buffer = buffer.slice(nl + 1);
				}
			});
		}
		const answer = new Promise<string>((resolve) => this.waiting.push(resolve));
		this.child.stdin.write(JSON.stringify({ op: "check", text, words }) + "\n");
		return answer.then((line) => (JSON.parse(line) as { ok: unknown }).ok);
	}

	close(): void {
		this.child?.kill();
		this.child = null;
	}
}

export class RustBridge {
	private child: ChildProcessWithoutNullStreams;
	private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>();
	private opened: { resolve: () => void; reject: (e: unknown) => void } | null = null;
	private buffer = "";
	private nextId = 1;

	private constructor() {
		this.child = spawn(bridgePath, [], { stdio: ["pipe", "pipe", "pipe"] });
		this.child.stdout.setEncoding("utf8");
		this.child.stdout.on("data", (chunk: string) => {
			this.buffer += chunk;
			let nl: number;
			while ((nl = this.buffer.indexOf("\n")) >= 0) {
				const line = this.buffer.slice(0, nl);
				this.buffer = this.buffer.slice(nl + 1);
				if (line.trim()) this.onLine(JSON.parse(line));
			}
		});
	}

	private onLine(msg: { id?: number; ok?: unknown; err?: unknown }): void {
		if (msg.id === undefined) {
			const o = this.opened;
			this.opened = null;
			if (msg.err) o?.reject(msg.err);
			else o?.resolve();
			return;
		}
		const p = this.pending.get(msg.id);
		if (!p) return;
		this.pending.delete(msg.id);
		if (msg.err !== undefined) p.reject(msg.err);
		else p.resolve(msg.ok);
	}

	static async open(root: string, readOnly = false): Promise<RustBridge> {
		const bridge = new RustBridge();
		await new Promise<void>((resolve, reject) => {
			bridge.opened = { resolve, reject };
			bridge.child.stdin.write(JSON.stringify({ open: root, readOnly }) + "\n");
		});
		return bridge;
	}

	/** An ordinary folder under documentForge's rules and commands. */
	static async openFolder(root: string): Promise<RustBridge> {
		const bridge = new RustBridge();
		await new Promise<void>((resolve, reject) => {
			bridge.opened = { resolve, reject: (e) => (bridge.close(), reject(e)) };
			bridge.child.stdin.write(JSON.stringify({ openFolder: root }) + "\n");
		});
		return bridge;
	}

	/** An ideas folder: its own commands, and those of the folder opened in it. */
	static async openIdeas(root: string): Promise<RustBridge> {
		const bridge = new RustBridge();
		await new Promise<void>((resolve, reject) => {
			bridge.opened = { resolve, reject: (e) => (bridge.close(), reject(e)) };
			bridge.child.stdin.write(JSON.stringify({ openIdeas: root }) + "\n");
		});
		return bridge;
	}

	/** The preview's stand-in for `peek_recent`: the summary of a folder by its path (no project needed), from the very code the app runs. */
	static peekRoot(root: string): Promise<unknown> {
		const bridge = new RustBridge();
		return new Promise((resolve, reject) => {
			const id = bridge.nextId++;
			bridge.pending.set(id, {
				resolve: (v) => (bridge.close(), resolve(v)),
				reject: (e) => (bridge.close(), reject(e)),
			});
			bridge.child.stdin.write(JSON.stringify({ id, peekRoot: root }) + "\n");
		});
	}

	/** The preview's stand-in for `recent_display`: the list with `home` (the "current user's" home) shortened to ~, by the code the app runs. */
	static displayPaths(list: string[], home: string | null): Promise<string[]> {
		const bridge = new RustBridge();
		return new Promise((resolve, reject) => {
			const id = bridge.nextId++;
			bridge.pending.set(id, {
				resolve: (v) => (bridge.close(), resolve(v as string[])),
				reject: (e) => (bridge.close(), reject(e)),
			});
			bridge.child.stdin.write(JSON.stringify({ id, displayPaths: list, home }) + "\n");
		});
	}

	/** Shaped like Tauri's `invoke`: `(command, { args })`. */
	readonly invoke: Invoke = (cmd, payload) =>
		new Promise((resolve, reject) => {
			const id = this.nextId++;
			this.pending.set(id, { resolve, reject });
			this.child.stdin.write(JSON.stringify({ id, cmd, args: (payload as { args?: unknown } | undefined)?.args ?? {} }) + "\n");
		});

	close(): void {
		this.child.stdin.end();
		this.child.kill();
	}
}
