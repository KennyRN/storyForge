import { homeRows, ordersNow, putAtHome, takeFromHome } from "../src/ui/homeZone";
import { readdirSync, readFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { FolderEntry } from "../src/folderBackend";
import { defaultWidths, fitWidths, LIMITS, NOTEBOOK_MIN, shareHeights } from "../src/ui/layout";
import { newNameProblem } from "../src/ui/newEntry";
import { foldersAbove, treeRows } from "../src/ui/treeRows";
import { parseViewState, parseWindowView } from "../src/ui/viewState";

const file = (p: string): FolderEntry => ({ path: p, kind: "file", size: 1, mtimeMs: 0 });
const folder = (p: string): FolderEntry => ({ path: p, kind: "folder", size: 0, mtimeMs: 0 });

describe("the file tree's rows", () => {
	const entries = [file("b.md"), folder("Src"), folder("Src/empty"), folder("docs"), file("docs/10 last.md"), file("docs/2 first.md"), folder("docs/deep"), folder("docs/deep/er"), file("docs/deep/er/x.markdown"), file("A.md")];
	const shown = (...open: string[]): string[] => treeRows(entries, new Set(open)).map((r) => "  ".repeat(r.depth) + r.name);

	it("puts folders first, in name order, and leaves out folders that hold no document", () => {
		expect(shown()).toEqual(["docs", "A", "b"]);
	});
	it("keeps a folder made here, empty as it is, with the folders above it", () => {
		expect(treeRows(entries, new Set(["src"]), new Set(["src/empty"])).map((r) => r.path)).toEqual(["docs", "Src", "Src/empty", "A.md", "b.md"]);
	});
	it("says what is wrong with a new page or folder's name", () => {
		const why = (kind: "file" | "folder", name: string, parent = ""): string | null => newNameProblem(kind, parent, name, entries);
		for (const ok of ["Plan", "Plan.md", "v1.2", "Café, 2nd"]) expect([ok, why("file", ok)]).toEqual([ok, null]);
		expect(why("file", "docs")).toBeNull(); // a folder's name is free for a page
		for (const bad of ["", " ", "a/b", "a:b", "..", ".x", "x.", "CON", "nul.txt"]) expect([bad, why("file", bad) !== null, why("folder", bad) !== null]).toEqual([bad, true, true]);
		expect([why("file", "a"), why("file", "2 FIRST", "docs"), why("folder", "src")].map((w) => w?.startsWith("There is already"))).toEqual([true, true, true]);
		expect([why("folder", "_df-recovery"), why("folder", "node_modules")].every((w) => w?.startsWith("That name is kept"))).toBe(true);
	});
	it("takes only .md off a document's name, and nothing off a folder's", () => {
		expect(treeRows([folder("v1.md"), file("v1.md/a.b.md"), file("c.MD"), file("c.markdown")], new Set(["v1.md"])).map((r) => r.name)).toEqual(["v1.md", "a.b", "c", "c.markdown"]);
	});
	it("shows what is in an open folder, counting numbers as numbers", () => {
		expect(shown("docs")).toEqual(["docs", "  deep", "  2 first", "  10 last", "A", "b"]);
		expect(shown("docs", "docs/deep", "docs/deep/er")).toContain("      x.markdown");
	});
	it("shows nothing of an open folder inside a closed one", () => {
		expect(shown("docs/deep")).toEqual(["docs", "A", "b"]);
	});
	it("names the folders above a document, outermost first", () => {
		expect(foldersAbove("a/b/c.md")).toEqual(["a", "a/b"]);
		expect(foldersAbove("c.md")).toEqual([]);
	});
});

describe("the panels' widths", () => {
	it("always leave the main editor its minimum, down to the smallest window", () => {
		const conf = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
		for (const win of [conf.app.windows[0].minWidth, 900, 1280, 2560]) {
			for (const set of [defaultWidths(win), { tree: 9999, secondary: 9999 }, { tree: 0, secondary: 0 }]) {
				const w = fitWidths(set, win);
				expect(win - 2 - w.tree - w.secondary, `${win} ${JSON.stringify(set)}`).toBeGreaterThanOrEqual(LIMITS.mainMin);
				expect(w.tree).toBeGreaterThanOrEqual(LIMITS.tree.min);
				expect(w.secondary).toBeGreaterThanOrEqual(LIMITS.secondary.min);
			}
		}
	});
});

describe("the notebooks' heights", () => {
	it("dragging between two moves only them, and leaves each its least", () => {
		expect(shareHeights([300, 200, 250], 0, 340)).toEqual([340, 160, 250]);
		expect(shareHeights([300, 200, 250], 1, 9999)).toEqual([300, 450 - NOTEBOOK_MIN, NOTEBOOK_MIN]);
		expect(shareHeights([300, 200, 250], 1, 0)).toEqual([300, NOTEBOOK_MIN, 450 - NOTEBOOK_MIN]);
		expect(readFileSync(new URL("../src/ui/app.css", import.meta.url), "utf8")).toContain(`min-height: ${NOTEBOOK_MIN}px; /* NOTEBOOK_MIN`);
	});
});

describe("the stored arrangement", () => {
	it("reads back what was stored, and ignores anything else", () => {
		const view = { main: "a.md", secondary: "b.md", expanded: ["docs"] };
		expect(parseViewState(JSON.stringify(view))).toEqual(view);
		const win = { widths: { tree: 200, secondary: 400 }, heights: [300, 200] };
		expect(parseWindowView(JSON.stringify(win))).toEqual(win);
		for (const bad of [null, "", "{", "null", "[]", '{"widths":{"tree":"x"},"heights":[1,0],"main":3,"expanded":"docs"}']) expect([parseViewState(bad), parseWindowView(bad)]).toEqual([{}, {}]);
	});
});

describe("documentForge's theme", () => {
	const root = fileURLToPath(new URL("../../", import.meta.url));
	const read = (p: string): string => readFileSync(path.join(root, p), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
	const theme = read("documentforge/src/ui/theme/theme.css");
	const palette = read("shared/theme/forge-temper.css");

	it("defines every property the shared editor, the shared kit and the window are drawn with", () => {
		const drawn = ["shared/editor/editor.css", "shared/kit/kit.css", "documentforge/src/ui/app.css"].map(read).join("\n");
		const missing = [...new Set([...`${drawn}\n${theme}`.matchAll(/var\((--[a-z0-9-]+)\s*\)/g)].map((m) => m[1]))].filter((v) => v !== "--depth" && !`${theme}\n${palette}\n${drawn}`.includes(`${v}:`)); // one with a fallback, `var(--x, 0px)`, needs no definition
		expect(missing).toEqual([]);
	});
	it("is the only place in documentForge that names a colour", () => {
		const ui = path.join(root, "documentforge/src/ui");
		const bad = readdirSync(ui).filter((f) => /\.(ts|css)$/.test(f) && /--ef-|\brgba?\(|#[0-9a-fA-F]{6}\b/.test(readFileSync(path.join(ui, f), "utf8")));
		expect(bad).toEqual([]);
	});
});

describe("the home zone", () => {
	const [file, folder] = (["file", "folder"] as const).map((kind) => (path: string) => ({ kind, path }) as Parameters<typeof homeRows>[0][number]);
	const entries = [file("a.md"), folder("notes"), file("notes/a.md"), folder("notes/deep"), file("notes/deep/b.md"), file("z.md")];
	const drawn = (home: string[], open: string[] = [], orders = new Map<string, string[]>()): string[][] => {
		const r = homeRows(entries, home, new Set(open), new Set(), orders);
		return [r.home, r.rest].map((rows) => rows.map((x) => "  ".repeat(x.depth) + x.path + (x.within ? ` (${x.within})` : "")));
	};
	it("shows what is at home only there, and keeps the place of what has gone", () => {
		expect(drawn(["z.md", "gone.md", "a.md"])).toEqual([["z.md", "a.md"], ["notes"]]);
		expect(drawn(["notes/a.md", "a.md"], ["notes"])).toEqual([["notes/a.md (notes)", "a.md"], ["notes", "  notes/deep", "z.md"]]);
		expect(drawn(["notes", "notes/deep/b.md"], ["notes", "notes/deep"])).toEqual([["notes", "  notes/deep", "  notes/a.md", "notes/deep/b.md"], ["a.md", "z.md"]]);
	});
	it("puts things before others, and last", () => {
		expect(putAtHome(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
		expect(putAtHome(["a", "b"], "A", null)).toEqual(["b", "A"]);
		expect(putAtHome(["a", "b"], "a", "a")).toEqual(["a", "b"]);
		expect(takeFromHome(["a", "b"], "A")).toEqual(["b"]);
	});
	it("starts a folder there from A to Z, puts what is new last, and forgets a folder that leaves", () => {
		const first = ordersNow(entries, ["notes"], new Map())!;
		expect(Object.fromEntries(first)).toEqual({ notes: ["notes/deep", "notes/a.md"], "notes/deep": ["notes/deep/b.md"] });
		expect(ordersNow(entries, ["notes"], first)).toBeNull();
		first.set("notes", ["notes/a.md", "notes/deep"]);
		expect(ordersNow([...entries, file("notes/0.md")], ["notes"], first)!.get("notes")).toEqual(["notes/a.md", "notes/deep", "notes/0.md"]);
		expect(drawn(["notes"], ["notes"], first)[0]).toEqual(["notes", "  notes/a.md", "  notes/deep"]);
		expect(ordersNow(entries, [], first)!.size).toBe(0);
	});
});
