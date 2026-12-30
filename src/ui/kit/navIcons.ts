import { NAV_SHAPES, type NavIconName } from "./navIconShapes";

export type { NavIconName };

/** One of the navigation icons (`navIconShapes.ts`), in the current text colour at the given size (a CSS length). */
export function navIcon(name: NavIconName, size = "1em"): SVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	const shape = NAV_SHAPES[name];
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("aria-hidden", "true");
	if (shape.outline) {
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("stroke-linecap", "round");
		svg.setAttribute("stroke-linejoin", "round");
	} else svg.setAttribute("fill", "currentColor");
	if (shape.evenOdd) svg.setAttribute("fill-rule", "evenodd");
	svg.classList.add("sf-icon", "sf-navicon");
	svg.dataset.icon = name;
	svg.style.width = size;
	svg.style.height = size;
	for (const d of shape.paths) {
		const path = document.createElementNS(ns, "path");
		path.setAttribute("d", d);
		svg.append(path);
	}
	return svg;
}
