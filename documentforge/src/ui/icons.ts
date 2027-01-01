import { createElement, type IconNode, PanelRight } from "lucide";

/** The Codex list's solid folder: the same shape as `FOLDER_FILLED` in storyForge's src/ui/kit/icons.ts. */
const FOLDER_FILLED: IconNode = [
	["path", { d: "M9 3a1 1 0 0 1 .608 .206l.1 .087l2.706 2.707h6.586a3 3 0 0 1 2.995 2.824l.005 .176v8a3 3 0 0 1 -2.824 2.995l-.176 .005h-14a3 3 0 0 1 -2.995 -2.824l-.005 -.176v-11a3 3 0 0 1 2.824 -2.995l.176 -.005h4z" }],
];

/** The chevron of storyForge's left panel: the same shape as `chevronDownIcon` in src/ui/kit/statsIcons.ts. */
const CHEVRON: IconNode = [["path", { d: "M6 9l6 6l6 -6" }]];

/** The chevron menu's own, supplied by Kenny: Tabler's folder-open and folder-plus, and Coolicons' pin and pin-off. Sources and licences: Icon Licences.md. */
const FOLDER_OPEN: IconNode = [["path", { d: "M5 19l2.757 -7.351a1 1 0 0 1 .936 -.649h12.307a1 1 0 0 1 .986 1.164l-.996 5.211a2 2 0 0 1 -1.964 1.625h-14.026a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v2" }]];
const FOLDER_PLUS: IconNode = [
	["path", { d: "M12 19h-7a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v3.5" }],
	["path", { d: "M16 19h6" }],
	["path", { d: "M19 16v6" }],
];
const PIN: IconNode = [["path", { d: "M12 3H16C17.10457 3 18 3.89543 18 5C18 6.10457 17.10457 7 16 7C15.44772 7 15 7.44772 15 8V11C15 13 19 13 19 15V16C19 16.55228 18.55228 17 18 17H6C5.44772 17 5 16.55228 5 16V15C5 13 9 13 9 11V8C9 7.44772 8.55228 7 8 7C6.89543 7 6 6.10457 6 5C6 3.89543 6.89543 3 8 3ZM12 17V21" }]];
const PIN_OFF: IconNode = [["path", { d: "M11 3H12H16C17.10457 3 18 3.89543 18 5C18 6.10457 17.10457 7 16 7C15.72386 7 15.47386 7.11193 15.2929 7.2929M18.7071 16.7071C18.52614 16.88807 18.27614 17 18 17H6C5.44772 17 5 16.55228 5 16V15C5 13 9 13 9 11V8C9 7.44772 8.55228 7 8 7C6.89543 7 6 6.10457 6 5C6 4.70653 6.06321 4.42782 6.17675 4.17675M12 17V21M4 2L22 20" }]];

/** Favourites: Lucide's folder-heart, and the same with the heart filled, until Kenny supplies theirs. */
const HEART = "M14.62 18.8A2.25 2.25 0 1 1 18 15.836a2.25 2.25 0 1 1 3.38 2.966l-2.626 2.856a.998.998 0 0 1-1.507 0z";
const FOLDER = "M10.638 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v3.417";
const FOLDER_HEART: IconNode = [["path", { d: FOLDER }], ["path", { d: HEART }]];
const FOLDER_HEART_FILLED: IconNode = [["path", { d: FOLDER }], ["path", { d: HEART, fill: "currentColor" }]];

/** Close: Tabler's circle-x, as in storyForge's src/ui/kit/actionIcons.ts. */
const CIRCLE_X: IconNode = [
	["path", { d: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" }],
	["path", { d: "M10 10l4 4m0 -4l-4 4" }],
];

/** Lucide icons (ISC; see Icon Licences.md). Importing only these keeps the bundle to them. */
const ICONS = { "folder-filled": FOLDER_FILLED, chevron: CHEVRON, secondary: PanelRight, "folder-open": FOLDER_OPEN, "folder-plus": FOLDER_PLUS, pin: PIN, unpin: PIN_OFF, favourite: FOLDER_HEART, unfavourite: FOLDER_HEART_FILLED, close: CIRCLE_X } satisfies Record<string, IconNode>;

/** An icon in the current text colour. Decorative: the control it sits in carries the label. */
export function icon(name: keyof typeof ICONS, size = 16): SVGElement {
	const svg = createElement(ICONS[name], { width: size, height: size, "aria-hidden": "true", ...(name === "folder-filled" ? { fill: "currentColor", stroke: "none" } : {}) });
	svg.classList.add("sf-icon");
	return svg;
}
