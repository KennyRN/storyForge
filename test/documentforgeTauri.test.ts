import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** documentForge's window may call only its own commands, as storyForge's may (test/tauriConfig.test.ts). */
const read = (p: string): string => readFileSync(fileURLToPath(new URL(`../documentforge/src-tauri/${p}`, import.meta.url)), "utf8");
const declared = [...(/COMMANDS: &\[&str\] = &\[([^\]]*)\]/.exec(read("build.rs"))?.[1].matchAll(/"([a-z_]+)"/g) ?? [])].map((m) => m[1]).sort();

describe("documentForge's shell", () => {
	it("grants the window its own commands, the hearing of events and being dragged by its top edge, and nothing else", () => {
		expect(readdirSync(fileURLToPath(new URL("../documentforge/src-tauri/capabilities", import.meta.url)))).toEqual(["main.json"]);
		const cap = JSON.parse(read("capabilities/main.json"));
		const own = (cap.permissions as string[]).filter((p) => !p.startsWith("core:"));
		expect(own.map((p) => p.replace(/^allow-/, "").replace(/-/g, "_")).sort()).toEqual(declared);
		expect((cap.permissions as string[]).filter((p) => p.startsWith("core:"))).toEqual(["core:event:allow-listen", "core:event:allow-unlisten", "core:window:allow-start-dragging", "core:window:allow-internal-toggle-maximize"]);
		expect(cap.remote).toBeUndefined();
	});

	it("registers exactly the declared commands", () => {
		const handler = /generate_handler!\[([\s\S]*?)\]/.exec(read("src/lib.rs"))?.[1] ?? "";
		expect(handler.split(",").map((s) => s.trim()).filter(Boolean).sort()).toEqual(declared);
	});

	it("allows no network, no global API and no plugin that reaches the disk", () => {
		const conf = JSON.parse(read("tauri.conf.json"));
		expect(conf.identifier).toBe("io.github.kennyrn.documentforge"); // its own data folder and its own single copy, apart from storyForge's
		expect(conf.app.withGlobalTauri).toBe(false);
		expect(conf.app.security.csp).toBe("default-src 'self'; connect-src ipc: http://ipc.localhost; font-src 'self'; img-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'");
		expect([...read("Cargo.toml").matchAll(/^tauri-plugin-([a-z-]+)/gm)].map((m) => m[1])).toEqual(["single-instance"]);
	});
});
