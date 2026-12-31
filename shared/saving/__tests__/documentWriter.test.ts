import { afterEach, describe, expect, it, vi } from "vitest";
import { type DocumentStore, DocumentWriter, type ReloadEvent, SAVE_DELAY_MS } from "../documentWriter";
import { createFirstFree, recoveryName } from "../recoveryFile";

/**
 * The shared writer over an ordinary folder of markdown files (what documentForge opens), with none of storyForge's folders or rules.
 * storyForge's own use of it is covered by `src/core/__tests__/proseWriter.test.ts` and the disk-safety suite.
 */
const NOW = new Date(2026, 11, 31, 9, 30, 0);

function folder(files: Record<string, string>) {
	const disk = new Map(Object.entries(files));
	const state = { editable: true, failWrites: null as Error | null, failRecovery: false };
	const calls = { changed: [] as string[], refreshed: [] as string[] };
	const store: DocumentStore<"markdown"> = {
		appName: "documentForge",
		canonical: (p) => [...disk.keys()].find((k) => k.toLowerCase() === p.toLowerCase()) ?? p,
		foldKey: (p) => p.toLowerCase(),
		scope: (p) => {
			const path = store.canonical(p);
			if (!disk.has(path)) return { refused: "the file doesn't exist" };
			return state.editable && path.endsWith(".md") ? { path, kind: "markdown" } : { refused: "not editable" };
		},
		refusal: (path, reason) => new Error(`won't edit ${path}: ${reason}`),
		read: async (p) => disk.get(p)!,
		write: async (p, expected, text) => {
			if (state.failWrites) throw state.failWrites;
			if (disk.get(p) !== expected) return "conflict";
			disk.set(p, text);
			return "written";
		},
		refusedBy: (e) => (e.message === "forbidden" ? "not allowed here" : null),
		recover: async (p, _kind, body, now) =>
			createFirstFree(
				(n) => recoveryName("recovery", p.replace(/\.md$/, ""), now, n),
				async (path) => {
					if (state.failRecovery) throw new Error("disk full");
					if (disk.has(path)) throw new Error("taken");
					disk.set(path, body);
				},
				(e) => (e as Error).message === "taken",
			),
		refresh: async (p) => void calls.refreshed.push(p),
		changed: async (p, _kind, _text, cause) => {
			calls.changed.push(`${p} ${cause}`);
			return [];
		},
		changedUnopened: async () => ({ kind: "no-session", changed: true }),
	};
	const recovered = () => [...disk].filter(([p]) => p.startsWith("recovery/"));
	return { disk, state, calls, recovered, writer: new DocumentWriter(store, { now: () => NOW }) };
}

afterEach(() => {
	vi.useRealTimers();
});

describe("the shared writer over an ordinary folder", () => {
	it("saves README.md after the delay, keeping its frontmatter and line endings", async () => {
		vi.useFakeTimers();
		const { writer, disk, calls } = folder({ "README.md": "---\r\ntitle: x\r\n---\r\nOld.\r\n" });
		const s = await writer.open("readme.md");
		expect([s.path, s.kind, s.body]).toEqual(["README.md", "markdown", "Old."]);
		s.setBody("New.\nTwo.");
		await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 1);
		expect(disk.get("README.md")).toContain("Old.");
		await vi.advanceTimersByTimeAsync(1);
		expect(disk.get("README.md")).toBe("---\r\ntitle: x\r\n---\r\nNew.\r\nTwo.\r\n");
		expect(s.dirty).toBe(false);
		expect(calls).toEqual({ changed: ["README.md save"], refreshed: ["README.md"] });
	});

	it("gives two panels asking for one file the same session", async () => {
		const { writer } = folder({ "docs/plan.md": "a\n" });
		const [a, b] = await Promise.all([writer.open("docs/plan.md"), writer.open("DOCS/plan.md")]);
		expect(a).toBe(b);
	});

	it("never overwrites an outside change: the disk wins and the author's text is recovered", async () => {
		const { writer, disk, recovered } = folder({ "docs/plan.md": "one\n" });
		const s = await writer.open("docs/plan.md");
		const heard: ReloadEvent[] = [];
		s.onReload((e) => heard.push(e));
		s.setBody("mine");
		disk.set("docs/plan.md", "theirs\n");
		expect(await s.save()).toMatchObject({ kind: "conflict", recoveryPath: "recovery/docs-plan 2026-12-31 093000.md" });
		expect(disk.get("docs/plan.md")).toBe("theirs\n");
		expect(recovered()).toEqual([["recovery/docs-plan 2026-12-31 093000.md", "mine"]]);
		expect(s.body).toBe("theirs");
		expect(heard).toMatchObject([{ cause: "conflict", body: "theirs" }]);
	});

	it("keeps the text in the session when it can be neither saved nor recovered", async () => {
		const { writer, disk, state } = folder({ "a.md": "one\n" });
		const s = await writer.open("a.md");
		s.setBody("mine");
		disk.set("a.md", "theirs\n");
		state.failRecovery = true;
		const result = await s.save();
		expect(result.kind).toBe("recovery-failed");
		expect(result.kind === "recovery-failed" && result.error.message).toBe("the file changed outside documentForge");
		expect([s.body, s.dirty]).toEqual(["mine", true]);
	});

	it("tries again after a passing disk error, and recovers on close if it lasts", async () => {
		const { writer, state, recovered } = folder({ "a.md": "one\n" });
		const s = await writer.open("a.md");
		s.setBody("mine");
		state.failWrites = new Error("busy");
		expect(await s.save()).toMatchObject({ kind: "error" });
		expect(recovered()).toEqual([]);
		expect(await s.close()).toMatchObject({ kind: "error", recoveryPath: "recovery/a 2026-12-31 093000.md" });
		expect(recovered().map(([, text]) => text)).toEqual(["mine"]);
		expect(() => s.setBody("late")).toThrow("won't edit a.md: the session is closed");
	});

	it("asks the app what may be edited, on opening and again before each save", async () => {
		const { writer, disk, state, recovered } = folder({ "a.md": "one\n", "a.txt": "x" });
		await expect(writer.open("a.txt")).rejects.toThrow("won't edit a.txt: not editable");
		await expect(writer.open("none.md")).rejects.toThrow("the file doesn't exist");
		const s = await writer.open("a.md");
		s.setBody("mine");
		state.editable = false;
		expect(await s.save()).toMatchObject({ kind: "refused", reason: "not editable" });
		state.editable = true;
		state.failWrites = new Error("forbidden");
		s.setBody("mine again");
		expect(await s.save()).toMatchObject({ kind: "refused", reason: "not allowed here" });
		expect(disk.get("a.md")).toBe("one\n");
		expect(recovered().map(([p, text]) => [p, text])).toEqual([
			["recovery/a 2026-12-31 093000.md", "mine"],
			["recovery/a 2026-12-31 093000 2.md", "mine again"],
		]);
	});

	it("reloads an open file changed outside, recovers unsaved text first, and hands an unopened file to the app", async () => {
		const { writer, disk, recovered } = folder({ "a.md": "one\n", "b.md": "b\n" });
		const s = await writer.open("a.md");
		disk.set("a.md", "two\n");
		expect(await writer.onDiskChanged("a.md", "two\n")).toEqual({ kind: "reloaded" });
		expect(s.body).toBe("two");
		expect(await writer.onDiskChanged("a.md", "two\n")).toEqual({ kind: "ignored" });
		s.setBody("mine");
		disk.set("a.md", "three\n");
		expect(await writer.onDiskChanged("a.md", "three\n")).toMatchObject({ kind: "recovered-and-reloaded" });
		expect(recovered().map(([, text]) => text)).toEqual(["mine"]);
		expect(s.body).toBe("three");
		expect(await writer.onDiskChanged("b.md", "c\n")).toEqual({ kind: "no-session", changed: true });
	});
});
