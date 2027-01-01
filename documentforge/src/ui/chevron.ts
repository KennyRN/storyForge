import { el } from "../../../shared/kit/dom";
import { type MenuItem, showMenu } from "../../../shared/kit/menu";
import { attachTooltip } from "../../../shared/kit/tooltip";
import { icon } from "./icons";

/** The left panel's menu, where storyForge has its own (src/ui/faces/navMenu.ts): a chevron at the right end of the window's top band. */
export function chevron(items: () => MenuItem[]): HTMLElement {
	const b = el("button", { class: "df-chevron", attrs: { type: "button", "aria-label": "Notebooks menu", "aria-haspopup": "menu", "aria-expanded": "false" } }, icon("chevron", 13));
	attachTooltip(b, "notebooks");
	// A press outside a menu closes it, so a press on the chevron has closed its own by the time it is clicked: that click only closes.
	let closing = false;
	let pressClosed = false;
	b.addEventListener("pointerdown", () => (pressClosed = closing));
	b.addEventListener("click", () => {
		if (pressClosed) return void (pressClosed = false);
		const r = b.getBoundingClientRect();
		b.setAttribute("aria-expanded", "true");
		showMenu(items(), { x: r.right, y: r.bottom, rightAligned: true }, {
			label: "Notebooks",
			returnTo: b,
			onClose: () => {
				b.setAttribute("aria-expanded", "false");
				closing = true;
				setTimeout(() => (closing = false));
			},
		});
	});
	return b;
}
