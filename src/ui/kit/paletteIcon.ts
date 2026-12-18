import { SQUARE_ROUNDED_PATH } from "./squareRounded";

/** A stand-in icon for the palette tools (decision 198): three of the app's rounded boxes, as colour chips. Kenny will supply the real one. */
export function paletteIcon(size = "20px"): SVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("fill", "currentColor");
	svg.setAttribute("aria-hidden", "true");
	svg.classList.add("sf-icon");
	svg.style.width = size;
	svg.style.height = size;
	for (const [x, y, o] of [[0, 0, 1], [12, 0, 0.7], [6, 12, 0.45]] as const) {
		const g = document.createElementNS(ns, "path");
		g.setAttribute("d", SQUARE_ROUNDED_PATH);
		g.setAttribute("transform", `translate(${x} ${y}) scale(.5)`);
		g.setAttribute("opacity", String(o));
		svg.append(g);
	}
	return svg;
}
