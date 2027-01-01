/** Writing a link to a file in GFM's own form, relative to the file that holds it. Pure. */
import { foldKey } from "../pathRules";

/** The path from the folder holding `fromFile` to `toPath`, with `../` for each folder climbed, unencoded. Both are relative to the same folder. */
export function relativeLinkPath(fromFile: string, toPath: string): string {
	const from = fromFile.split("/").slice(0, -1);
	const to = toPath.split("/");
	let common = 0;
	while (common < from.length && common < to.length - 1 && foldKey(from[common]) === foldKey(to[common])) common++;
	return [...Array(from.length - common).fill(".."), ...to.slice(common)].join("/");
}

/** Encodes a path for a link: each segment's space, brackets, parentheses, `#`, `?` and `%` (the slashes stay). */
export function encodeLinkPath(path: string): string {
	return path
		.split("/")
		.map((seg) => (seg === ".." || seg === "." ? seg : seg.replace(/[ \[\]()#?%]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`)))
		.join("/");
}

/** The complete link to a file, as written from `fromFile`: `[text](relative%20path.md)`. */
export function linkMarkdown(fromFile: string, toPath: string, text: string): string {
	return `[${text.replace(/[\[\]\\]/g, (c) => `\\${c}`)}](${encodeLinkPath(relativeLinkPath(fromFile, toPath))})`;
}
