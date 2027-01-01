import { countWordsInLine } from "./wordCount";

/** The cycle lengths the author can choose, in words (Brief 23 §2.2, decision 178). */
export const CYCLE_LENGTHS = [300, 500, 750] as const;
export type CycleLength = (typeof CYCLE_LENGTHS)[number];

/**
 * Where the cycling guide draws its lines: a place in each paragraph (a line of the file) at whose end the chapter's running word count has passed another
 * multiple of `every`. A paragraph that passes several has one line.
 *
 * It counts as `countWords` does, so its lines fall where the chapter's own count says: comments are taken out first, and one that runs over several
 * lines joins what is on either side of it. `body` is the chapter without its frontmatter, as the editor holds it.
 */
export function cyclePoints(body: string, every: number): number[] {
	const points: number[] = [];
	let words = 0;
	const end = (text: string, at: number): void => {
		const before = Math.floor(words / every);
		words += countWordsInLine(text);
		if (Math.floor(words / every) > before) points.push(at);
	};
	let line = ""; // the line so far, without its comments
	let from = 0;
	let open = body.indexOf("<!--");
	for (;;) {
		const newline = body.indexOf("\n", from);
		const stop = newline === -1 ? body.length : newline;
		if (open !== -1 && open < from) open = body.indexOf("<!--", from);
		const close = open !== -1 && open < stop ? body.indexOf("-->", open + 4) : -1;
		if (close !== -1) {
			line += body.slice(from, open);
			from = close + 3;
			continue;
		}
		end(line + body.slice(from, stop), stop);
		if (newline === -1) return points;
		line = "";
		from = newline + 1;
	}
}
