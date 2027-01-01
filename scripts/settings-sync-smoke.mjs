#!/usr/bin/env node
// The settings-sync check in the built app (docs/settings-sync.md, Fix 6): macOS only, outside `npm test`. It starts the BUILT app
// on a fixture copy with a temporary HOME, then changes project.md from outside (a plain overwrite, as a sync tool does) while
// the app is open and reads the window through accessibility: the session readout appears at once when switched on from outside,
// and a setting changed in the app while the file holds another value names the replaced one in a notice. Keys go through the typing guard.
// Usage: npm run test:settings-sync [-- path/to/Story Studio.app] [--shots <folder>]
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { guardedTyping } from "./lib/typingGuard.mjs";

const root = resolve(fileURLToPath(import.meta.url), "../..");
const BUNDLE_ID = "io.github.kennyrn.storyforge";
const DATA_FOLDER = `Library/Application Support/${BUNDLE_ID}`;
const args = process.argv.slice(2);
const shotsAt = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;
const appArg = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--shots");
const app = resolve(appArg ?? join(root, "src-tauri/target/universal-apple-darwin/release/bundle/macos/Story Studio.app"));
const binary = join(app, "Contents/MacOS/storyforge");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, a) => spawnSync(cmd, a, { encoding: "utf8" });
const osa = (script, ...a) => run("osascript", ["-e", script, ...a]);
const fail = (msg) => {
	console.error(`\nREFUSED/FAILED: ${msg}`);
	process.exit(1);
};
if (process.platform !== "darwin") fail("macOS only.");
if (!existsSync(binary)) fail(`no built app at ${app}. Run npm run app:build first.`);
if (run("pgrep", ["-ix", "storyforge"]).stdout.trim()) fail("Story Studio is already running. Quit it first.");
if (/CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(run("sh", ["-c", "ioreg -n Root -d1 -a"]).stdout.replace(/\s+/g, " ").replace(/> </g, "><"))) fail("the screen is locked: the window can't be driven.");
if (osa('tell application "System Events" to get name of first process').status !== 0) fail("System Events is not allowed to drive apps. Give this terminal Accessibility permission.");

const findScript = `on run argv
	set role_ to item 1 of argv
	set prefix to item 2 of argv
	set act to item 3 of argv
	set nth to (item 4 of argv) as integer
	set seen to 0
	tell application "System Events" to tell (first process whose bundle identifier is "io.github.kennyrn.storyforge")
		if (count of windows) is 0 then return "nowindow"
		set els to entire contents of window 1
		repeat with i from 1 to count of els
			set e to item i of els
			set r to "?"
			set n to ""
			try
				set r to (role of e) as string
				set n to (name of e) as string
			end try
			if r is role_ and n starts with prefix then
				set seen to seen + 1
			end if
			if r is role_ and n starts with prefix and seen is nth then
				if act is "size" then
					set sz to size of e
					set w to item 1 of sz
					set h to item 2 of sz
					return "found " & (w as text) & "x" & (h as text)
				end if
				if act is "frame" then
					set p to position of e
					set sz to size of e
					return "found " & ((item 1 of p) as text) & "," & ((item 2 of p) as text) & "," & ((item 1 of sz) as text) & "," & ((item 2 of sz) as text)
				end if
				if act is "focusrow" then
					-- a Codex row is the group just before its name in the accessibility tree
					set focused of (item (i - 1) of els) to true
					return "found " & n
				end if
				if act is "click" then click e
				-- an accessibility action, not a mouse click (decision 102)
				if act is "press" then
					perform action "AXPress" of e
					return "found " & n
				end if
				if act is "enabled" then return "found " & ((enabled of e) as string)
				if act is "focus" then
					set focused of e to true
				end if
				if act is "isfocused" then return "found " & ((focused of e) as string)
				if act is "value" then return "found " & ((value of e) as string)
				return "found " & n
			end if
		end repeat
	end tell
	return "none"
end run`;
const find = (role, prefix, act = "none", nth = 1) => {
	// A focus action brings the test copy to the front, by its process id, through the guard (decision 91); nothing else here changes the front window.
	if (act === "focus" || act === "focusrow") typing.bringToFront();
	return (osa(findScript, role, prefix, act, String(nth)).stdout || "").trim();
};
const widthOf = (role, prefix, nth = 1) => {
	const out = find(role, prefix, "size", nth);
	const m = /^found (\d+)x(\d+)$/.exec(out);
	return m ? Number(m[1]) : null;
};
const frameOf = (role, prefix, nth = 1) => {
	const m = /^found (-?\d+),(-?\d+),(\d+),(\d+)$/.exec(find(role, prefix, "frame", nth));
	return m ? m.slice(1).map(Number) : null;
};
const valueOf = (role, prefix, nth = 1) => {
	const out = find(role, prefix, "value", nth);
	return out.startsWith("found ") ? out.slice(6) : null;
};
async function until(fn, ms = 15000) {
	const end = Date.now() + ms;
	while (Date.now() < end) {
		const v = fn();
		if (v) return v;
		await sleep(250);
	}
	return null;
}
// One key at a time, 40 ms apart: a whole string sent in one burst arrives faster than anyone types, and the built
// app (1.0.0 included) then drops spaces and letters while an aid is replacing a word.
// Every keystroke goes through the typing guard (decision 72): nothing is typed unless the test copy is in front with a text box focused.
const typing = guardedTyping({ osa, fail, pid: () => child.pid }); // keys are posted to the test copy's own process (decision 90)
const sendKeys = typing.sendKeys;



const dir = realpathSync(mkdtempSync(join(tmpdir(), "sf-sync-")));
const home = join(dir, "home");
const project = join(dir, "proj");
cpSync(join(root, "test/fixtures/series"), project, { recursive: true });
mkdirSync(join(project, "_backstage/storyforge"), { recursive: true });
const settingsFile = join(project, "_backstage/storyforge/project.md");
const base = (extra) => `---\nformat-version: 1\n${extra}---\n`;
writeFileSync(settingsFile, base(""));
// Start dates (Tweaks 3 §1.5): the copy carries `project-started` in series.md and `book-started` in the novel's own file, as a project made by 1.12.3 does.
// The app opening it must write nothing (checked below, byte for byte, before anything is changed from outside).
const seriesFile = join(project, "_story-library/series.md");
const novelFile = join(project, "_story-library/novel-aaa.md");
writeFileSync(seriesFile, readFileSync(seriesFile, "utf8").replace("---\n", "---\nproject-started: 2026-03-04\n"));
writeFileSync(novelFile, readFileSync(novelFile, "utf8").replace("---\n", "---\nbook-started: 2026-03-04\n"));
const treeHash = (dirPath, out = {}, base_ = dirPath) => {
	for (const e of readdirSync(dirPath, { withFileTypes: true })) {
		const full = join(dirPath, e.name);
		if (e.isDirectory()) treeHash(full, out, base_);
		else out[full.slice(base_.length)] = createHash("sha256").update(readFileSync(full)).digest("hex");
	}
	return out;
};
const beforeOpen = treeHash(project);
const data = join(home, DATA_FOLDER);
mkdirSync(data, { recursive: true });
writeFileSync(join(data, "recent.json"), JSON.stringify([project]));
if (shotsAt) mkdirSync(shotsAt, { recursive: true });
const problems = [];
const windowNumber = () =>
	spawnSync("osascript", ["-l", "JavaScript", "-e", `ObjC.import('CoreGraphics'); const l = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, 0))); const w = l.find((x) => x.kCGWindowOwnerPID === ${child.pid} && x.kCGWindowLayer === 0); w ? String(w.kCGWindowNumber) : ''`], { encoding: "utf8" }).stdout.trim();
const windowShot = (name) => {
	if (!shotsAt) return;
	const id = windowNumber();
	if (!id) return void problems.push(`no picture "${name}": the test copy's window wasn't found (a picture is never taken of the screen)`);
	spawnSync("screencapture", ["-x", "-o", "-l", id, join(shotsAt, `${name}.png`)]);
};

const child = spawn(binary, [], { env: { ...process.env, HOME: home }, stdio: "ignore" });
process.on("exit", () => child.kill("SIGKILL"));
for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(sig, () => process.exit(1));
const hasReadout = () => find("AXGroup", "Current session").startsWith("found");
const chapterFile = join(project, "_story-library/aaa/ch-a1.md");
const noticeShown = (prefix, nth = 1) => ["AXStaticText", "AXGroup", "AXButton"].some((r) => find(r, prefix, "none", nth).startsWith("found"));
const GONE = "The project’s settings file has gone";
const UNREADABLE = "The project’s settings file can";
const NEWER = "This project was upgraded";
// The shortcut can't be posted (only a letter or digit with modifiers), so the menu item is pressed by its accessibility action, after the same check as a key.
const openSettingsDialog = () => {
	typing.assertReady("opening Settings through the menu", true);
	osa('tell application "System Events" to tell (first process whose bundle identifier is "io.github.kennyrn.storyforge") to click menu item "Settings…" of menu 1 of menu bar item "Story Studio" of menu bar 1');
};
// "Hide the series pane" shows only for a standalone story (Brief 19), so a control every story has stands in for it.
const settingControl = () => find("AXPopUpButton", "Opens in", "enabled");
const TYPED = "Sync check text.";
try {
	if (!(await until(() => find("AXButton", "Open Project").startsWith("found")))) fail("the app's window never appeared");
	if (!(await until(() => find("AXButton", "The Lantern Cycle").startsWith("found"), 8000))) fail("the temporary HOME did not redirect the app's data folder");
	find("AXButton", "The Lantern Cycle", "click");
	if (!(await until(() => find("AXTextArea", "Text").startsWith("found")))) fail("the project did not open");
	await sleep(1200);
	// Opening wrote nothing: every file in the project is byte for byte what it was before the app opened it (the start-date keys included).
	const afterOpen = treeHash(project);
	const changed = [...new Set([...Object.keys(beforeOpen), ...Object.keys(afterOpen)])].filter((k) => beforeOpen[k] !== afterOpen[k]);
	if (changed.length) problems.push(`opening the project wrote to it: ${changed.join(", ")}`);
	else console.log("opening the project (with project-started and book-started in it) wrote nothing: every file byte for byte as before");
	if (hasReadout()) problems.push("the session readout was showing before anything was switched on");
	windowShot("sync-before");
	// 1. Outside: switch the readout on and bold to green-blue.
	writeFileSync(settingsFile, base("show-session-readout: true\nbold-colour: flash-b01\n"));
	if (!(await until(() => hasReadout(), 8000))) problems.push("the session readout did not appear after project.md was changed from outside");
	await sleep(600);
	windowShot("sync-after-outside-edit");
	const good = readFileSync(settingsFile, "utf8");

	// 1a. Fix 8: Settings opens with focus inside; a tab pressed by its accessibility action, then Escape, closes it. (A real mouse click is
	//     not used; the preview tests cover the pointer. This shows the built app's window.)
	typing.bringToFront(); // by process id, through the guard: nothing else may have taken the front since the stages above
	await sleep(300);
	openSettingsDialog();
	if (!(await until(() => settingControl().startsWith("found"), 8000))) problems.push("the settings dialog did not open");
	await sleep(500);
	windowShot("modal-settings-opened");
	const pressed = ["AXRadioButton", "AXButton", "AXTab"].some((r) => find(r, "Writing", "press").startsWith("found"));
	if (!pressed) problems.push("no Writing tab to press");
	await sleep(600);
	windowShot("modal-settings-after-tab-press");
	typing.keyOnControl("key code 53");
	if (!(await until(() => !settingControl().startsWith("found"), 4000))) problems.push("Escape did not close Settings after a tab was pressed");
	await sleep(400);

	// 1b. Deleted from outside (how the real watcher reports it can only be proved here, the preview has no watcher): the last values stay,
	//     a notice says settings return to their defaults at the next open, once, and the app does not recreate the file.
	rmSync(settingsFile);
	if (!(await until(() => noticeShown(GONE), 8000))) problems.push("no notice that the settings file has gone");
	await sleep(2500);
	if (noticeShown(GONE, 2)) problems.push("the deleted-file notice appeared more than once");
	if (existsSync(settingsFile)) problems.push("project.md came back on its own after it was deleted");
	if (!hasReadout()) problems.push("the readout went when project.md was deleted: the last values should stay");
	windowShot("sync-after-delete");
	writeFileSync(settingsFile, good); // it comes back from outside: read again, nothing said
	await sleep(1500);

	// 2. Type text in the chapter (through the typing guard: nothing is typed unless the test copy is in front with a text box focused).
	if (!(await until(() => find("AXTextArea", "Text", "focus").startsWith("found")))) fail("no chapter text box to type in");
	await sleep(400);
	typing.sendKeys(TYPED);
	if (!(await until(() => readFileSync(chapterFile, "utf8").includes(TYPED), 10000))) problems.push("the typed text did not reach the chapter on disk");

	// 3. Unreadable YAML from outside: told once, and a settings change is refused (the controls are off). (Done before the newer
	//    format, in a writable project, so that the refusal is the settings check and not the whole project being read-only.)
	writeFileSync(settingsFile, "---\nformat-version: 1\nstory-kind: [unclosed\n---\n");
	if (!(await until(() => noticeShown(UNREADABLE), 8000))) problems.push("no notice that the settings file can't be read");
	await sleep(1500);
	if (noticeShown(UNREADABLE, 2)) problems.push("the unreadable-file notice appeared more than once");
	writeFileSync(settingsFile, "---\nformat-version: 1\nstory-kind: [still unclosed\n---\n");
	await sleep(2000);
	if (noticeShown(UNREADABLE, 2)) problems.push("a second unreadable edit gave the notice again");
	openSettingsDialog();
	if (!(await until(() => settingControl().startsWith("found"), 8000))) problems.push("the settings dialog did not open");
	else if (settingControl() !== "found false") problems.push(`while project.md was unreadable the settings controls were still enabled (${settingControl()})`);
	windowShot("sync-unreadable-settings");
	// Escape closes Settings (Fix 8, decision 119; this stage used Done only because Escape failed, decision 103). The key goes to the test
	// copy's own process through the guard: focus starts on the selected section, which is not a text box, so it is `keyOnControl`.
	typing.keyOnControl("key code 53");
	if (!(await until(() => !settingControl().startsWith("found"), 4000))) problems.push("Escape did not close Settings");
	await sleep(600);
	writeFileSync(settingsFile, good);
	await sleep(2000);
	openSettingsDialog();
	if (!(await until(() => settingControl() === "found true", 8000))) problems.push(`once project.md read again the settings controls did not come back (${settingControl()})`);
	if (!find("AXButton", "Done", "press").startsWith("found")) problems.push("no Done button to close Settings");
	await sleep(600);

	// 4. A newer format arriving from outside: a sticky notice; Close and Reopen by its accessibility action; the project comes back
	//    read-only with the typed text in the chapter and project.md exactly as written.
	const newer = "---\nformat-version: 9\n---\n";
	writeFileSync(settingsFile, newer);
	if (!(await until(() => noticeShown(NEWER), 8000))) problems.push("no notice that the project was upgraded elsewhere");
	windowShot("sync-newer-notice");
	await sleep(6500);
	if (!noticeShown(NEWER)) problems.push("the newer-format notice faded: it should stay until dismissed");
	if (!find("AXButton", "Close and Reopen", "press").startsWith("found")) problems.push("no Close and Reopen button to press");
	if (!(await until(() => noticeShown("This project was made by a newer"), 20000))) problems.push("the project did not come back read-only (no read-only notice)");
	await sleep(800);
	windowShot("sync-reopened-read-only");
	if (!readFileSync(chapterFile, "utf8").includes(TYPED)) problems.push("the typed text is not in the chapter after Close and Reopen");
	if (readFileSync(settingsFile, "utf8") !== newer) problems.push("project.md changed during Close and Reopen");
	if (!readFileSync(seriesFile, "utf8").includes("project-started: 2026-03-04") || !readFileSync(novelFile, "utf8").includes("book-started: 2026-03-04")) problems.push("a start-date key was lost");
	void rmSync;
} finally {
	child.kill("SIGKILL");
	await sleep(300);
	rmSync(dir, { recursive: true, force: true });
}
console.log("");
if (problems.length === 0) console.log("PASS  an outside change to project.md applies at once; unreadable YAML is told once and settings are refused; a newer format gives a sticky notice, and Close and Reopen (by its accessibility action) brings the project back read-only with the typed text saved and project.md unchanged");
else {
	console.log("FAIL  the built app did not follow project.md as it should");
	for (const p of problems) console.log(`        - ${p}`);
}
process.exit(problems.length === 0 ? 0 : 1);
