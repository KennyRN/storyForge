/**
 * Tabler's square-rounded check, plus and x (MIT; `Icon Licences.md`), drawn as 2 px outlines on the 24 px grid, as Kenny supplied them (decision 201):
 * the theme mode's and the palette maker's Save, New and Close, which are hover icons (muted at rest, the accent on hover).
 */
const BOX = "M12 3c7.2 0 9 1.8 9 9c0 7.2 -1.8 9 -9 9c-7.2 0 -9 -1.8 -9 -9c0 -7.2 1.8 -9 9 -9";
const MARKS = { check: ["M9 12l2 2l4 -4"], plus: ["M15 12h-6", "M12 9v6"], x: ["M10 10l4 4m0 -4l-4 4"] } as const;
/** Three more of Tabler's outlines (MIT), as Kenny supplied them (decision 204): pencil (rename), duplicate and trash (delete). They have no box. */
const PLAIN = {
	pencil: ["M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4", "M13.5 6.5l4 4"],
	duplicate: ["M7 9.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667v-8.666", "M11 14h6", "M14 11v6", "M4.012 16.737a2 2 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1"],
	trash: ["M4 7l16 0", "M10 11l0 6", "M14 11l0 6", "M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12", "M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"],
} as const;

export function actionIcon(kind: keyof typeof MARKS | keyof typeof PLAIN, size = "24px"): SVGElement {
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
	const paths = kind in PLAIN ? PLAIN[kind as keyof typeof PLAIN] : [...MARKS[kind as keyof typeof MARKS], BOX];
	for (const d of paths) {
		const path = document.createElementNS(ns, "path");
		path.setAttribute("d", d);
		svg.append(path);
	}
	return svg;
}
