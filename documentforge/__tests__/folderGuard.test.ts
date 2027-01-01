import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { checkFolderGuard, checkIdeasGuard, type FolderOp } from "../../shared/folder/folderGuard";

/** The table documentForge's Rust guard passes too (`src-tauri/fs/tests/folder.rs`). */
const { rows } = JSON.parse(readFileSync(new URL("../../test/guard-spec/folder-guard.json", import.meta.url), "utf8")) as { rows: (FolderOp & { id: string; expect: string })[] };

it("gives every row of the table its expected result", () => {
	expect(rows.length).toBeGreaterThanOrEqual(62);
	expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
	expect(rows.filter((r) => (checkFolderGuard(r) === null) !== (r.expect === "allow")).map((r) => r.id)).toEqual([]);
});

/** And the ideas folder's table, which Rust passes in `src-tauri/fs/tests/ideas.rs`. */
it("gives every row of the ideas table its expected result", () => {
	const ideas = JSON.parse(readFileSync(new URL("../../test/guard-spec/ideas-guard.json", import.meta.url), "utf8")) as { rows: (FolderOp & { id: string; expect: string })[] };
	expect(ideas.rows.length).toBeGreaterThanOrEqual(30);
	expect(ideas.rows.filter((r) => (checkIdeasGuard(r) === null) !== (r.expect === "allow")).map((r) => r.id)).toEqual([]);
});
