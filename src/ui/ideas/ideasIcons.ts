import type { WorkspaceIconName } from "../../../shared/workspace/workspaceIcon";
import { CIRCLE_PLUS } from "../kit/circlePlus";

/** Ideas' icons: Tabler's outlines (MIT; `Icon Licences.md`) and the family's add sign, 2 px lines on a 24 px grid, in the current text colour. */
const FOLDER_OPEN = ["M5 19l2.757 -7.351a1 1 0 0 1 .936 -.649h12.307a1 1 0 0 1 .986 1.164l-.996 5.211a2 2 0 0 1 -1.964 1.625h-14.026a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v2"];
const ICONS = {
	bulb: ["M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7", "M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3", "M9.7 17l4.6 0"],
	back: ["M5 12l14 0", "M5 12l6 6", "M5 12l6 -6"],
	add: [CIRCLE_PLUS],
	"folder-plus": ["M12 19h-7a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v3.5", "M16 19h6", "M19 16v6"],
	"folder-open": FOLDER_OPEN,
	folder: ["M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2"],
	document: ["M14 3v4a1 1 0 0 0 1 1h4", "M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2", "M9 9l1 0", "M9 13l6 0", "M9 17l6 0"],
	chevron: ["M9 6l6 6l-6 6"],
	secondary: ["M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12", "M15 4l0 16"],
	close: ["M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "M10 10l4 4m0 -4l-4 4"],
} satisfies Record<WorkspaceIconName | "bulb" | "back" | "add" | "folder-plus", string[]>;

/** Decorative: the control it sits in carries the label. `size` is in pixels, or a CSS length. */
export function ideasIcon(name: keyof typeof ICONS, size: number | string = 24): SVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	for (const [key, value] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(key, value);
	svg.classList.add("sf-icon");
	svg.style.width = svg.style.height = typeof size === "number" ? `${size}px` : size;
	for (const d of ICONS[name]) {
		const path = document.createElementNS(ns, "path");
		path.setAttribute("d", d);
		svg.append(path);
	}
	return svg;
}
