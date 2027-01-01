import { createElement, type IconNode, PanelRight, PinOff } from "lucide";

/** The Codex list's solid folder: the same shape as `FOLDER_FILLED` in storyForge's src/ui/kit/icons.ts. */
const FOLDER_FILLED: IconNode = [
	["path", { d: "M9 3a1 1 0 0 1 .608 .206l.1 .087l2.706 2.707h6.586a3 3 0 0 1 2.995 2.824l.005 .176v8a3 3 0 0 1 -2.824 2.995l-.176 .005h-14a3 3 0 0 1 -2.995 -2.824l-.005 -.176v-11a3 3 0 0 1 2.824 -2.995l.176 -.005h4z" }],
];

/** The chevron of storyForge's left panel: the same shape as `chevronDownIcon` in src/ui/kit/statsIcons.ts. */
const CHEVRON: IconNode = [["path", { d: "M6 9l6 6l6 -6" }]];

/** Lucide icons (ISC; see Icon Licences.md). Importing only these keeps the bundle to them. */
const ICONS = { "folder-filled": FOLDER_FILLED, chevron: CHEVRON, secondary: PanelRight, unpin: PinOff } satisfies Record<string, IconNode>;

/** An icon in the current text colour. Decorative: the control it sits in carries the label. */
export function icon(name: keyof typeof ICONS, size = 16): SVGElement {
	const svg = createElement(ICONS[name], { width: size, height: size, "aria-hidden": "true", ...(name === "folder-filled" ? { fill: "currentColor", stroke: "none" } : {}) });
	svg.classList.add("sf-icon");
	return svg;
}
