/**
 * Tabler's square-rounded check, plus and x (MIT; `Icon Licences.md`), drawn as 2 px outlines on the 24 px grid, as Kenny supplied them (decision 201):
 * the theme mode's and the palette maker's Save, New and Close, which are hover icons (muted at rest, the accent on hover).
 */
const BOX = "M12 3c7.2 0 9 1.8 9 9c0 7.2 -1.8 9 -9 9c-7.2 0 -9 -1.8 -9 -9c0 -7.2 1.8 -9 9 -9";
const MARKS = { check: ["M9 12l2 2l4 -4"], plus: ["M15 12h-6", "M12 9v6"], x: ["M10 10l4 4m0 -4l-4 4"] } as const;

export function actionIcon(kind: keyof typeof MARKS, size = "24px"): SVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("fill", "none");
	svg.setAttribute("stroke", "currentColor");
	svg.setAttribute("stroke-width", "2");
	svg.setAttribute("stroke-linecap", "round");
	svg.setAttribute("stroke-linejoin", "round");
	svg.setAttribute("aria-hidden", "true");
	svg.classList.add("sf-icon");
	svg.style.width = size;
	svg.style.height = size;
	for (const d of [...MARKS[kind], BOX]) {
		const path = document.createElementNS(ns, "path");
		path.setAttribute("d", d);
		svg.append(path);
	}
	return svg;
}
