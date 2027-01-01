import { FORMATTING_DEFAULTS, FORMATTING_KEYS, type FormattingKey, type ProjectSettings } from "../../app/settings";
import { temperColour, type TemperColour } from "../../core/temperColours";

/** What each of the author's formatting colours paints (`theme/purposes.css` holds where they start). */
const PURPOSES: Readonly<Record<FormattingKey, string>> = {
	boldColour: "emphasis-bold",
	italicColour: "emphasis-italic",
	boldItalicColour: "emphasis-bold-italic",
	linkColour: "link",
	quoteColour: "quote-bg",
	quoteEdgeColour: "quote-edge",
	codeColour: "code-bg",
	tableHeadingColour: "table-head",
};

/** A Temper colour as CSS. */
export const temperCss = (name: TemperColour): string => `var(--${name})`;

/** Draws the author's formatting colours. One that is the default sets nothing, so the page is left exactly as the theme has it. */
export function applyFormatting(settings: ProjectSettings | undefined, root: HTMLElement): void {
	for (const key of FORMATTING_KEYS) {
		const chosen = temperColour(settings?.[key] ?? FORMATTING_DEFAULTS[key]);
		if (chosen === FORMATTING_DEFAULTS[key]) root.style.removeProperty(`--purpose-${PURPOSES[key]}`);
		else root.style.setProperty(`--purpose-${PURPOSES[key]}`, temperCss(chosen));
	}
}
