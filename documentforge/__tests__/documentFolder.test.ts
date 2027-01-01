import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { available, RustBridge } from "../../test/helpers/rustBridge";
import { DocumentFolder } from "../src/documentFolder";
import { FolderBackend } from "../src/folderBackend";

/** An ordinary folder on the real disk, through the Rust code the app will run. */
const cleanup: (() => void)[] = [];
afterEach(() => {
	for (const f of cleanup.splice(0).reverse()) f();
});

const NOW = new Date(2026, 11, 31, 9, 30, 0);

async function open(files: Record<string, string | Buffer>) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "df-folder-"));
	cleanup.push(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
	const put = (rel: string, text: string | Buffer) => {
		fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
		fs.writeFileSync(path.join(root, rel), text);
	};
	for (const [rel, text] of Object.entries(files)) put(rel, text);
	const bridge = await RustBridge.openFolder(root);
	cleanup.push(() => bridge.close());
	const backend = new FolderBackend(bridge.invoke);
	const folder = await DocumentFolder.open(backend, { now: () => NOW });
	const all = () => (fs.readdirSync(root, { recursive: true }) as string[]).filter((p) => fs.statSync(path.join(root, p)).isFile()).map((p) => p.replace(/\\/g, "/")).sort();
	return { root, put, get: (rel: string) => fs.readFileSync(path.join(root, rel), "utf8"), all, backend, folder };
}

describe.skipIf(!available())("an ordinary folder", () => {
	it("opens any folder, lists its documents and writes nothing", async () => {
		const files = { "README.md": "# Hi\n", "docs/plan.md": "x\n", "src/main.rs": "fn main() {}", ".git/config": "x" };
		const { folder, all } = await open(files);
		expect(folder.entries().map((e) => e.path)).toEqual(["README.md", "docs", "docs/plan.md", "src"]);
		expect(all()).toEqual(Object.keys(files).sort());
		expect((await open({})).folder.entries()).toEqual([]);
	});

	it("saves README.md and docs/plan.md, changing nothing but the text", async () => {
		const { folder, get, all } = await open({ "README.md": "---\r\ntitle: x\r\n---\r\n# Old\r\n", "docs/plan.md": "one" });
		const a = await folder.writer.open("readme.md");
		const b = await folder.writer.open("docs/plan.md");
		expect([a.path, a.body, b.body]).toEqual(["README.md", "# Old", "one"]);
		a.setBody("# New\n\nTwo");
		b.setBody("two");
		expect((await folder.writer.flushAll()).map((r) => r.kind)).toEqual(["saved", "saved"]);
		expect(get("README.md")).toBe("---\r\ntitle: x\r\n---\r\n# New\r\n\r\nTwo\r\n");
		expect(get("docs/plan.md")).toBe("two");
		expect(all()).toEqual(["README.md", "docs/plan.md"]);
	});

	it("never overwrites another program's change: the text goes to a recovery file, kept apart by folder", async () => {
		const { folder, put, get, all } = await open({ "README.md": "one\n", "docs/README.md": "one\n" });
		for (const p of ["README.md", "docs/README.md"]) {
			const s = await folder.writer.open(p);
			s.setBody(`mine in ${p}`);
			put(p, "theirs\n");
			expect((await s.save()).kind).toBe("conflict");
			expect([s.body, get(p)]).toEqual(["theirs", "theirs\n"]);
		}
		expect(all()).toEqual(["README.md", "_df-recovery/README 2026-12-31 093000.md", "_df-recovery/docs/README 2026-12-31 093000.md", "docs/README.md"]);
		expect(get("_df-recovery/docs/README 2026-12-31 093000.md")).toBe("mine in docs/README.md");
	});

	it("keeps the text when the file is deleted while it is being edited, and doesn't bring the file back", async () => {
		const { root, folder, get, all } = await open({ "a.md": "one\n" });
		const s = await folder.writer.open("a.md");
		s.setBody("mine");
		fs.rmSync(path.join(root, "a.md"));
		expect(await s.save()).toMatchObject({ kind: "refused", reason: "the file no longer exists" });
		expect(all()).toEqual(["_df-recovery/a 2026-12-31 093000.md"]);
		expect(get("_df-recovery/a 2026-12-31 093000.md")).toBe("mine");
	});

	it("says why a file can't be opened", async () => {
		const { folder, backend } = await open({ "latin.md": Buffer.from([0x63, 0xe9]), "notes.txt": "x", ".Later.md.icloud": "stub", "_backstage/storyforge/project.md": "x", "docs/a.md": "x" });
		await expect(folder.writer.open("latin.md")).rejects.toThrow("isn't UTF-8 text");
		const why = (p: string) => folder.writer.open(p).then(() => "opened", (e: Error) => e.message);
		expect(await why("notes.txt")).toBe(`documentForge won't edit "notes.txt": only markdown documents (.md and .markdown) are edited`);
		expect(await why("Later.md")).toContain("has not been downloaded yet");
		expect(await why("none.md")).toContain("the file doesn't exist");
		expect(await why("../x.md")).toContain("not a safe relative path");
		expect(await why("_backstage/storyforge/project.md")).toContain("storyForge's own data");
		await expect(backend.save("notes.txt", "x", "y")).rejects.toMatchObject({ code: "FORBIDDEN" });
		await expect(backend.createRecovery("docs/b.md", "y")).rejects.toMatchObject({ code: "FORBIDDEN" });
	});

	it("makes an empty document and a folder, never over anything", async () => {
		const { folder, backend, get, all } = await open({ "a.md": "one\n" });
		await folder.create("folder", "Plans");
		await folder.create("file", "Plans/June.md");
		expect(folder.entries().map((e) => e.path)).toEqual(["Plans", "Plans/June.md", "a.md"]);
		const s = await folder.writer.open("Plans/June.md");
		s.setBody("Sow.");
		expect((await s.save()).kind).toBe("saved");
		await expect(folder.create("file", "a.md")).rejects.toMatchObject({ code: "EEXIST" });
		await expect(folder.create("file", "gone/x.md")).rejects.toMatchObject({ code: "ENOENT" });
		await expect(backend.create("folder", "_backstage")).rejects.toMatchObject({ code: "FORBIDDEN" });
		expect([get("a.md"), get("Plans/June.md"), all()]).toEqual(["one\n", "Sow.", ["Plans/June.md", "a.md"]]);
	});

	it("sees a new file once the folder is listed again, and leaves open documents alone", async () => {
		const { folder, put } = await open({ "a.md": "one\n" });
		const s = await folder.writer.open("a.md");
		s.setBody("typing");
		put("new/b.md", "b\n");
		expect(folder.refusal("new/b.md")).toBe("the file doesn't exist");
		await folder.relist();
		expect((await folder.writer.open("new/b.md")).body).toBe("b");
		expect([s.body, s.dirty, folder.writer.session("a.md") === s]).toEqual(["typing", true, true]);
	});
});

it("refuses two files whose names differ only by capitals, where the disk allows them", async () => {
	const entries = ["Notes.md", "notes.md"].map((p) => ({ path: p, kind: "file", size: 1, mtimeMs: 0 }));
	const folder = await DocumentFolder.open(new FolderBackend(async () => ({ entries, truncated: true })));
	await expect(folder.writer.open("Notes.md")).rejects.toThrow("same name apart from capitalisation");
	expect(folder.truncated).toBe(true);
});
