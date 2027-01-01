import type { Face } from "./model";

/**
 * What each side is made of, in one place. The editing side is built from the storytelling side's parts (decision 180): the same left panel and the
 * same chapter editor, with the editing tools in the context panel (decision 181) and an open Codex entry under the Codex list.
 */
export interface Side {
	/** The left panel's name for the screen reader. */
	name: string;
	/** Which left panel it has; also the page's `data-face`, which the stylesheets lay the workspace out by. */
	left: "storytelling" | "storyforge";
	/** The workspace is the chapter being written, uncovered. */
	writing: boolean;
	/** The context panel holds the editing tools. */
	tools: boolean;
}

export const SIDES: Record<Face, Side> = {
	storytelling: { name: "Storytelling", left: "storytelling", writing: true, tools: false },
	editing: { name: "Editing", left: "storytelling", writing: true, tools: true },
	storyforge: { name: "Library", left: "storyforge", writing: false, tools: false },
};
