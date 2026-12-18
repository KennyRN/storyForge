#!/usr/bin/env node
// Brief 25 (H2): pictures of the built app's window in the theme mode: no note open, a note open, each section open,
// the sample notices showing and the leaving dialog. macOS only, outside `npm test`. It starts the BUILT app on a throwaway fixture copy with a
// temporary HOME, opens the project by an accessibility press, and takes pictures of the test copy's window only
// (`screencapture -l` with its window number, never the screen). It types nothing and sends no key.
// Usage: node scripts/gfm-shots.mjs <folder for the pictures> [path/to/storyForge.app]
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { guardedTyping } from "./lib/typingGuard.mjs";

const root = resolve(fileURLToPath(import.meta.url), "../..");
const BUNDLE_ID = "io.github.kennyrn.storyforge";
const args = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith("--"));
const out = resolve(positional[0] ?? fail("give a folder for the pictures"));
const app = resolve(positional[1] ?? join(root, "src-tauri/target/universal-apple-darwin/release/bundle/macos/storyForge.app"));
const binary = join(app, "Contents/MacOS/storyforge");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, a) => spawnSync(cmd, a, { encoding: "utf8" });
const osa = (script, ...a) => run("osascript", ["-e", script, ...a]);
function fail(msg) {
	console.error(`\nREFUSED/FAILED: ${msg}`);
	process.exit(1);
}
if (process.platform !== "darwin") fail("macOS only.");
if (!existsSync(binary)) fail(`no built app at ${app}. Run npm run app:build first.`);
if (run("pgrep", ["-ix", "storyforge"]).stdout.trim()) fail("storyForge is already running. Quit it first.");
if (/CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(run("sh", ["-c", "ioreg -n Root -d1 -a"]).stdout.replace(/\s+/g, " ").replace(/> </g, "><"))) fail("the screen is locked.");
if (osa('tell application "System Events" to get name of first process').status !== 0) fail("System Events is not allowed to drive apps. Give this terminal Accessibility permission.");

const dir = realpathSync(mkdtempSync(join(tmpdir(), "sf-tm-")));
const home = join(dir, "home");
const project = join(dir, "proj");
cpSync(join(root, "test/fixtures/series"), project, { recursive: true });

const chapter = "# The harbour wakes\n\nSynthetic words.\n";
writeFileSync(join(project, "_story-library/aaa/ch-a1.md"), chapter);
mkdirSync(join(project, "_backstage/storyforge"), { recursive: true });
writeFileSync(join(project, "_backstage/storyforge/project.md"), "---\nformat-version: 1\n---\n");
const data = join(home, `Library/Application Support/${BUNDLE_ID}`);
mkdirSync(data, { recursive: true });
writeFileSync(join(data, "recent.json"), JSON.stringify([project]));
mkdirSync(join(data, "project-ui"), { recursive: true });
writeFileSync(join(data, "project-ui", `${createHash("sha256").update(project).digest("hex")}.json`), JSON.stringify({ selectedNovel: null, selectedObject: null, collapsedCodexFolderIds: [], leftWidth: 288, loreWidth: 288, widthUnit: "px", widthsLinked: false }));
mkdirSync(out, { recursive: true });

// Presses the first element (any role) whose name starts with `prefix`; `skip` presses the n-th match.
const pressScript = `on run argv
	set prefix to item 1 of argv
	tell application "System Events" to tell process "storyforge"
		if (count of windows) is 0 then return "nowindow"
		set els to entire contents of window 1
		repeat with e in els
			set n to ""
			try
				set n to (name of e) as string
			end try
			if n starts with prefix then
				try
					perform action "AXScrollToVisible" of e
				end try
				try
					perform action "AXPress" of e
					return "found"
				on error
					click e
					return "found"
				end try
			end if
		end repeat
	end tell
	return "none"
end run`;
const press = (prefix) => (osa(pressScript, prefix).stdout || "").trim().startsWith("found");
// A real click at the centre of the first element whose name starts with `prefix` (Kenny allowed it for this run; the test copy is brought to the front first).
const posScript = `on run argv
	tell application "System Events" to tell process "storyforge"
		set els to entire contents of window 1
		repeat with e in els
			set n to ""
			try
				set n to (name of e) as string
			end try
			if n starts with (item 1 of argv) then
				try
					set p to position of e
					set z to size of e
					set cx to ((item 1 of p) + ((item 1 of z) / 2)) as integer
					set cy to ((item 2 of p) + ((item 2 of z) / 2)) as integer
					return (cx as text) & "," & (cy as text)
				end try
			end if
		end repeat
	end tell
	return "none"
end run`;
let typing;
const realClick = (prefix) => {
	typing.bringToFront();
	const pos = (osa(posScript, prefix).stdout || "").trim();
	if (!/^\d+,\d+$/.test(pos)) return false;
	spawnSync("sleep", ["0.3"]);
	return spawnSync("cliclick", [`c:${pos}`]).status === 0;
};
const menuItem = (menu, item) => osa(`tell application "System Events" to tell process "storyforge" to click menu item "${item}" of menu "${menu}" of menu bar 1`).status === 0;
const resize = (w, h) => osa(`tell application "System Events" to tell process "storyforge" to set size of window 1 to {${w}, ${h}}`);
async function until(fn, ms = 15000) {
	const end = Date.now() + ms;
	while (Date.now() < end) {
		if (fn()) return true;
		await sleep(250);
	}
	return false;
}
const child = spawn(binary, [], { env: { ...process.env, HOME: home }, stdio: "ignore" });
const ended = new Promise((r) => child.once("exit", r));
process.once("exit", () => child.kill("SIGKILL"));
for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) process.once(sig, () => process.exit(1));
typing = guardedTyping({ osa, fail, pid: () => child.pid });
const windowNumber = () =>
	spawnSync("osascript", ["-l", "JavaScript", "-e", `ObjC.import('CoreGraphics'); const l = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, 0))); const w = l.find((x) => x.kCGWindowOwnerPID === ${child.pid} && x.kCGWindowLayer === 0); w ? String(w.kCGWindowNumber) : ''`], { encoding: "utf8" }).stdout.trim();
const shot = (name) => {
	const id = windowNumber();
	if (!id) return console.log(`no picture "${name}": the test copy's window wasn't found`);
	spawnSync("screencapture", ["-x", "-o", "-l", id, join(out, `${name}.png`)]);
	console.log(`saved ${name}.png`);
};
try {
	if (!(await until(() => press("The Lantern Cycle")))) fail("the app's window or the project card never appeared");
	await sleep(2500);
	resize(1280, 900);
	await sleep(1200);
	shot("0-before");
	console.log("menu", menuItem("View", "Theme Mode"));
	await sleep(2500);
	shot("1-no-note");
	console.log("open Hereward", realClick("Hereward"));
	await sleep(1200);
	shot("2-note-open");
	realClick("Hereward");
	await sleep(600);
	for (const [i, section] of ["text styles"].entries()) {
		console.log("section", section, realClick(section));
		await sleep(900);
		if (i === 0) shot("3-section-text-styles");
	}
	// The card scrolls; closing the two sections above brings the colours into view without scrolling.
	console.log("close fonts", realClick("fonts"), "close text styles", realClick("text styles"));
	await sleep(500);
	console.log("open colours", realClick("colours"));
	await sleep(900);
	shot("4-section-colours");
	console.log("notices", press("Show sample notices"));
	await sleep(1200);
	shot("5-sample-notices");
	// The leaving dialog: change one hex by typing, under the typing guard, then press Close.
	typing.bringToFront();
	const focused = osa(`tell application "System Events" to tell process "storyforge"
		set els to entire contents of window 1
		repeat with e in els
			set n to ""
			try
				set n to (name of e) as string
			end try
			try
				if n is "" or n is "missing value" then set n to (description of e) as string
			end try
			if n starts with "sur-panel-bg colour" then
				set focused of e to true
				return "found"
			end if
		end repeat
		return "none"
	end tell`).stdout.trim();
	console.log("hex box focused", focused);
	if (focused === "found") {
		await sleep(300);
		typing.key('keystroke "a" using command down');
		typing.sendKeys("112233");
		await sleep(700);
		shot("6-hex-changed");
		console.log("close", press("Close"));
		await sleep(900);
		shot("7-leaving-dialog");
	}
	} finally {
	child.kill();
	await Promise.race([ended, sleep(5000)]);
	if (child.exitCode === null) child.kill("SIGKILL");
}
console.log(`pictures are in ${out}`);
