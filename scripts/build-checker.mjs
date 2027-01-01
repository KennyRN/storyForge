/**
 * Builds the checking helper (src-tauri/checker, docs/checker.md) and puts it where the app is built from.
 *
 *   node scripts/build-checker.mjs --dev                                 beside a development build of the app
 *   node scripts/build-checker.mjs [--target <triple>]                   for the bundler, for this computer or a named target
 *   node scripts/build-checker.mjs --target universal-apple-darwin       both kinds of Mac, and the two joined
 *
 * The bundler looks for `src-tauri/binaries/storyforge-checker-<triple>` (src-tauri/tauri.bundle.conf.json) and puts it in the app beside storyForge itself.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const tauri = fileURLToPath(new URL("../src-tauri/", import.meta.url));
const run = (program, args) => execFileSync(program, args, { cwd: tauri, stdio: "inherit" });
const args = process.argv.slice(2);
const NAME = "storyforge-checker";

if (args.includes("--dev")) {
	const exe = process.platform === "win32" ? ".exe" : "";
	run("cargo", ["build", "-p", NAME, "--profile", "helper"]);
	mkdirSync(`${tauri}target/debug`, { recursive: true });
	copyFileSync(`${tauri}target/helper/${NAME}${exe}`, `${tauri}target/debug/${NAME}${exe}`);
} else {
	const host = () => /host: (\S+)/.exec(execFileSync("rustc", ["-vV"], { encoding: "utf8" }))[1];
	const wanted = args.includes("--target") ? args[args.indexOf("--target") + 1] : host();
	const universal = wanted === "universal-apple-darwin";
	mkdirSync(`${tauri}binaries`, { recursive: true });
	const made = (universal ? ["aarch64-apple-darwin", "x86_64-apple-darwin"] : [wanted]).map((triple) => {
		const exe = triple.includes("windows") ? ".exe" : "";
		run("cargo", ["build", "-p", NAME, "--release", "--target", triple]);
		const out = `${tauri}binaries/${NAME}-${triple}${exe}`;
		copyFileSync(`${tauri}target/${triple}/release/${NAME}${exe}`, out);
		return out;
	});
	if (universal) run("lipo", ["-create", "-output", `${tauri}binaries/${NAME}-universal-apple-darwin`, ...made]);
}
