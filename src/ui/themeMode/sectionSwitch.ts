import { el } from "../kit/dom";
import type { Face } from "../model";

/** The theme mode's sections, by the names Kenny gave them, in his order. */
const SECTIONS: readonly { side: Face; label: string }[] = [
	{ side: "storytelling", label: "Storytelling" },
	{ side: "editing", label: "Editing" },
	{ side: "storyforge", label: "storyForge" },
];

/**
 * The three toggles at the top of the theme mode's right panel (Kenny, 30 December 2026): each shows its side of the app and that side's formatting
 * options. One is always chosen, so they are one choice out of several (the family guide's 9.2.1): the chosen one blue, the others ordinary buttons.
 */
export function buildSectionSwitch(choose: (side: Face) => void): { element: HTMLElement; show(side: Face): void } {
	const buttons = SECTIONS.map(({ side, label }, i) =>
		el("button", {
			class: "sf-button sf-tm-section",
			dataset: { section: side },
			attrs: { type: "button", role: "radio", "aria-checked": "false" },
			text: label,
			on: {
				click: () => choose(side),
				keydown: (e) => {
					const next = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
					if (!next) return;
					e.preventDefault();
					const to = (i + next + SECTIONS.length) % SECTIONS.length;
					buttons[to].focus();
					choose(SECTIONS[to].side);
				},
			},
		}),
	);
	const element = el("div", { class: "sf-tm-card sf-tm-sections", attrs: { role: "radiogroup", "aria-label": "Section" } }, ...buttons);
	return {
		element,
		show: (side) =>
			buttons.forEach((b, i) => {
				const chosen = SECTIONS[i].side === side;
				b.classList.toggle("is-chosen", chosen);
				b.setAttribute("aria-checked", String(chosen));
				b.tabIndex = chosen ? 0 : -1;
			}),
	};
}
