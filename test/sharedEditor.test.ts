import { readdirSync, readFileSync, statSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * `shared/editor/` is one editor used by storyForge and documentForge, so a flaw fixed there is fixed in both. That holds only
 * while it knows nothing of either app: it may import itself and the packages named here, and nothing else. What an app needs to
 * tell it (its documents, links and names) goes in through the options.
 */
const ROOT = fileURLToPath(new URL("../shared/editor/", import.meta.url));
const PACKAGES = new Set(["@codemirror/commands", "@codemirror/language", "@codemirror/search", "@codemirror/state", "@codemirror/view", "@lezer/common", "@lezer/markdown"]);
const TEST_ONLY = new Set(["vitest"]);

const walk = (dir: string): string[] =>
	readdirSync(dir).flatMap((name) => {
		const p = path.join(dir, name);
		return statSync(p).isDirectory() ? walk(p) : [p];
	});
/** Every module a file names: static and type imports, re-exports, `import("…")`, and a style sheet's `@import` and `url()`. */
const named = (text: string): string[] => [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+(?:url\()?|\burl\()["']([^"']+)["']/g)].map((m) => m[1]);

describe("the shared editor stands alone", () => {
	const files = walk(ROOT);

	it("finds the editor's files", () => {
		expect(files.map((f) => path.basename(f))).toEqual(expect.arrayContaining(["editor.ts", "dressingPlan.ts", "typingAids.ts", "markdownTree.ts", "editor.css"]));
	});

	it("imports only itself and its named packages", () => {
		const bad: string[] = [];
		for (const f of files) {
			const inTests = f.includes(`${path.sep}__tests__${path.sep}`);
			for (const spec of named(readFileSync(f, "utf8"))) {
				const ok = spec.startsWith(".") ? !path.relative(ROOT, path.resolve(path.dirname(f), spec)).startsWith("..") : PACKAGES.has(spec) || (inTests && TEST_ONLY.has(spec));
				if (!ok) bad.push(`${path.relative(ROOT, f)}: ${spec}`);
			}
		}
		expect(bad).toEqual([]);
	});
});
