/**
 * The Fonts page's hover icons (muted at rest, the accent on hover), 2 px outlines on a 24 px grid: Save and Close is Tabler's circle-check, Close its
 * circle-x (MIT), and Reset MingCute's refresh-1 (Apache 2.0); supplied by Kenny, 1 January 2027 (`Icon Licences.md`).
 */
const ICONS = {
	save: ["M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "M9 12l2 2l4 -4"],
	reset: ["M19.9604 10.4097L18.2523 10.0285C18.1445 10.0044 18.083 10.1473 18.1746 10.209L20.8482 12.0104C20.9141 12.0549 21.0027 12.0083 21.0021 11.9288C20.9993 11.537 20.9706 11.1486 20.9175 10.7658C20.435 7.29054 17.9316 4.27169 14.3295 3.30652C9.52833 2.02004 4.5933 4.86928 3.30682 9.67048C2.02034 14.4717 4.86959 19.4067 9.67078 20.6932C13.4947 21.7178 17.4035 20.119 19.4863 17"],
	close: ["M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "M10 10l4 4m0 -4l-4 4"],
} as const;

export function actionIcon(kind: keyof typeof ICONS, size = "24px"): SVGElement {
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
	for (const d of ICONS[kind]) {
		const path = document.createElementNS(ns, "path");
		path.setAttribute("d", d);
		svg.append(path);
	}
	return svg;
}
