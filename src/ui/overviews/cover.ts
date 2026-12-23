import type { CoverTarget } from "../../app/appLife";
import { readBookFrontmatter } from "../../core/book";
import { bookBackstagePath, seriesBackstagePath } from "../../core/paths";
import { readSeriesFrontmatter } from "../../core/series";
import { coverErrorIcon } from "../kit/coverErrorIcon";
import { photoIcon } from "../kit/photoIcon";
import { el } from "../kit/dom";
import { menuPoint, showMenu } from "../kit/menu";
import type { AppModel } from "../model";

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
/** What each window's model has drawn: blob URLs by cover, kept until the file changes (its name, size or time), and the covers already reported as not showing, by version (one notice per failure, not one per redraw). Kept by model, so the theme mode's sample never takes the place of the project's covers. */
interface CoverMemory {
	shown: Map<string, { version: string; url: string }>;
	reported: Set<string>;
}
const memories = new WeakMap<AppModel, CoverMemory>();
const memoryOf = (model: AppModel): CoverMemory => {
	let m = memories.get(model);
	if (!m) memories.set(model, (m = { shown: new Map(), reported: new Set() }));
	return m;
};
/** Lets go of a model's pictures (the theme mode closing). */
export function forgetCovers(model: AppModel): void {
	for (const { url } of memories.get(model)?.shown.values() ?? []) URL.revokeObjectURL(url);
	memories.delete(model);
}
const targetKey = (t: CoverTarget): string => (t.kind === "series" ? "series" : `book:${t.code}`);

/**
 * A cover: the image if there is one that Rust will read, otherwise a placeholder (a missing, unreadable or
 * unrecognised image is never an error). It is a button. With no cover recorded, clicking it asks Rust to show the open panel (the
 * window never names a path); with one, it opens a small floating menu, Change Cover… and Remove Cover (Brief 14 §1.4), reachable by
 * keyboard (Return or Space on the button, then the arrow keys). Remove Cover clears `cover-image` and retires the file to `.trash/`
 * (recoverable, so no confirmation).
 */
export function coverBox(model: AppModel, target: CoverTarget, title: string): HTMLElement {
	const running = model.running;
	const { shown, reported } = memoryOf(model);
	const project = running?.opened.project;
	const readOnly = !running || !!running.readOnlyReason;
	const name = !project ? null : target.kind === "series" ? readSeriesFrontmatter(project).coverImage : (readBookFrontmatter(project, target.code)?.coverImage ?? null);
	const folder = target.kind === "series" ? seriesBackstagePath() : bookBackstagePath(target.code);
	const entry = project && name ? project.entry(`${folder}/${name}`) : undefined;
	const ext = name?.split(".").pop()?.toLowerCase() ?? "";
	const readable = !!entry && entry.kind === "file" && name === `cover.${ext}` && ext in MIME;

	const box = el("button", { class: "sf-cover", attrs: { type: "button", "aria-label": `Choose a cover for ${title}` }, dataset: { cover: targetKey(target) } });
	box.disabled = readOnly;
	const recorded = !!name;
	if (recorded) box.setAttribute("aria-haspopup", "menu");
	box.addEventListener("click", () => {
		if (!recorded) return void model.chooseCover(target);
		showMenu(
			[
				{ label: "Change Cover…", onSelect: () => model.chooseCover(target) },
				{ label: "Remove Cover", onSelect: () => model.removeCover(target) },
			],
			menuPoint(box),
			{ className: "sf-menu--rows", label: `Cover of ${title}` },
		);
	});
	/** A cover that is recorded but can't be shown (Tweaks 1, §1.8): a `bg_red` box with the "!" rounded square cut out of it, in the cover's shape; the colour is the signal. */
	const errorState = (): void => {
		box.replaceChildren(coverErrorIcon("50%"));
		box.dataset.state = "error";
		box.setAttribute("aria-label", `The cover of ${title} could not be shown. Change or remove it`);
	};
	const placeholder = (): void => {
		box.replaceChildren(photoIcon("50%")); // half the box's width, centred, a cut-out in the colour of what the box sits on; its name for the screen reader is "No cover"
		box.dataset.state = "placeholder";
		// A recorded cover whose picture is not on screen (still being read, missing or unreadable) says so: the name is how a check, and a screen reader, tells a drawn cover from a placeholder.
		box.setAttribute("aria-label", recorded ? `Change or remove the cover of ${title} (no picture is shown)` : `Choose a cover for ${title}`);
	};
	/** A cover that is recorded but can't be shown is never a silent "No cover": a notice says what failed (once per version). */
	const failed = (version: string, why: string): void => {
		errorState();
		const key = `${targetKey(target)}|${version}`;
		if (reported.has(key)) return;
		reported.add(key);
		model.notices.notify({ kind: "error", text: `The cover of ${title} could not be shown: ${why}`, key: `cover-${targetKey(target)}` });
	};
	if (recorded && !readable) errorState(); // a recorded cover whose file is missing, or isn't a name the app reads: the same red box (no new notice: none was given before)
	else placeholder();
	if (readable && entry && name) {
		const version = `${name}|${entry.size}|${entry.mtimeMs}`;
		const show = (url: string): void => {
			const img = el("img", { class: "sf-cover-image", attrs: { src: url, alt: "" } });
			// A file the window can't draw (not a picture, or blocked) is a placeholder and a notice, never a broken image or silence.
			img.addEventListener("error", () => failed(version, "the file is not an image the window can draw."));
			box.replaceChildren(img);
			box.dataset.state = "image";
			// The label says what is true: a cover is on screen. (A button's children are not exposed, so this is also how a check sees it.)
			box.setAttribute("aria-label", `Change or remove the cover of ${title}`);
		};
		const key = targetKey(target);
		const cached = shown.get(key);
		if (cached?.version === version) show(cached.url);
		else {
			void model.controller
				.readCover(target, name)
				.then((bytes) => {
					const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: MIME[ext] }));
					const old = shown.get(key);
					if (old) URL.revokeObjectURL(old.url);
					shown.set(key, { version, url });
					show(url);
				})
				.catch((e) => failed(version, (e as { message?: string })?.message ?? String(e)));
		}
	}
	return box;
}
