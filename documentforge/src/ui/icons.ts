import { createElement, type IconNode } from "lucide";

/** The Codex list's solid folder: the same shape as `FOLDER_FILLED` in storyForge's src/ui/kit/icons.ts. */
const FOLDER_FILLED: IconNode = [
	["path", { d: "M9 3a1 1 0 0 1 .608 .206l.1 .087l2.706 2.707h6.586a3 3 0 0 1 2.995 2.824l.005 .176v8a3 3 0 0 1 -2.824 2.995l-.176 .005h-14a3 3 0 0 1 -2.995 -2.824l-.005 -.176v-11a3 3 0 0 1 2.824 -2.995l.176 -.005h4z" }],
];

/** The chevron of storyForge's left panel: the same shape as `chevronDownIcon` in src/ui/kit/statsIcons.ts. */
const CHEVRON: IconNode = [["path", { d: "M6 9l6 6l6 -6" }]];

/** The chevron menu's own, supplied by Kenny: Tabler's folder-open and folder-plus, and Coolicons' pin. Sources and licences: Icon Licences.md. */
const FOLDER_OPEN: IconNode = [["path", { d: "M5 19l2.757 -7.351a1 1 0 0 1 .936 -.649h12.307a1 1 0 0 1 .986 1.164l-.996 5.211a2 2 0 0 1 -1.964 1.625h-14.026a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v2" }]];
const FOLDER_PLUS: IconNode = [
	["path", { d: "M12 19h-7a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v3.5" }],
	["path", { d: "M16 19h6" }],
	["path", { d: "M19 16v6" }],
];
const PIN: IconNode = [["path", { d: "M12 3H16C17.10457 3 18 3.89543 18 5C18 6.10457 17.10457 7 16 7C15.44772 7 15 7.44772 15 8V11C15 13 19 13 19 15V16C19 16.55228 18.55228 17 18 17H6C5.44772 17 5 16.55228 5 16V15C5 13 9 13 9 11V8C9 7.44772 8.55228 7 8 7C6.89543 7 6 6.10457 6 5C6 3.89543 6.89543 3 8 3ZM12 17V21" }]];
/** Pinned: Coolicons' solid pin, also supplied by Kenny. */
const PIN_SOLID: IconNode = [["path", { d: "M8 2H16C17.657 2 19 3.343 19 5C19 6.657 17.657 8 16 8V11C16 11.179 16.137 11.312 16.265 11.419C16.604 11.701 17.055 11.909 17.447 12.106C17.991 12.378 18.545 12.653 19.015 13.044C19.621 13.549 20 14.198 20 15V16C20 17.105 19.105 18 18 18H13V21C13 21.552 12.552 22 12 22C11.448 22 11 21.552 11 21V18H6C4.895 18 4 17.105 4 16V15C4 14.198 4.379 13.549 4.985 13.044C5.455 12.653 6.009 12.378 6.553 12.106C6.945 11.909 7.396 11.701 7.735 11.419C7.863 11.312 8 11.179 8 11V8C6.343 8 5 6.657 5 5C5 3.343 6.343 2 8 2Z" }]];

/** Favourites, supplied by Kenny: Tabler's folder-heart. With its heart filled, the notebook is a favourite already. */
const HEART = "M18 22l3.35 -3.284a2.143 2.143 0 0 0 .005 -3.071a2.242 2.242 0 0 0 -3.129 -.006l-.224 .22l-.223 -.22a2.242 2.242 0 0 0 -3.128 -.006a2.143 2.143 0 0 0 -.006 3.071l3.355 3.296";
const FOLDER = "M10.5 19h-5.5a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v2";
const FOLDER_HEART: IconNode = [["path", { d: FOLDER }], ["path", { d: HEART }]];
const FOLDER_HEART_FILLED: IconNode = [["path", { d: FOLDER }], ["path", { d: HEART, fill: "currentColor" }]];

/** Which panel a document is in, supplied by Kenny: Tabler's filled circle-chevron-right for the centre, circle-chevrons-right for the right. */
const IN_MAIN: IconNode = [["path", { d: "M12 2c5.523 0 10 4.477 10 10a10 10 0 0 1 -20 0c0 -5.523 4.477 -10 10 -10m-.293 6.293a1 1 0 0 0 -1.414 0l-.083 .094a1 1 0 0 0 .083 1.32l2.292 2.293l-2.292 2.293a1 1 0 0 0 1.414 1.414l3 -3a1 1 0 0 0 0 -1.414z" }]];
const IN_SECONDARY: IconNode = [["path", { d: "M12.073 1.868c5.494 .04 9.926 4.505 9.926 10c0 5.494 -4.432 9.959 -9.926 10c-5.494 .04 -9.992 -4.36 -10.073 -9.853v-.295c.081 -5.493 4.579 -9.893 10.073 -9.852m-2.366 6.425a1 1 0 0 0 -1.414 0l-.083 .094a1 1 0 0 0 .083 1.32l2.292 2.293l-2.292 2.293a1 1 0 0 0 1.414 1.414l3 -3a1 1 0 0 0 0 -1.414zm4 0a1 1 0 0 0 -1.414 0l-.083 .094a1 1 0 0 0 .083 1.32l2.292 2.293l-2.292 2.293a1 1 0 0 0 1.414 1.414l3 -3a1 1 0 0 0 0 -1.414z" }]];

/** The home zone: MingCute's home-3, supplied by Kenny. */
const HOME: IconNode = [["path", { d: "M13.2279 2.68839C12.5057 2.12666 11.4944 2.12666 10.7722 2.68839L2.38841 9.20909C1.63605 9.79426 2.04989 11.0002 3.00297 11.0002H4.00005V19.0002C4.00005 20.1048 4.89548 21.0002 6.00005 21.0002H10V15.0002C10 13.8957 10.8954 13.0002 12 13.0002C13.1046 13.0002 14 13.8957 14 15.0002V21.0002H18.0001C19.1046 21.0002 20.0001 20.1048 20.0001 19.0002V11.0002H20.9971C21.9492 11.0002 22.3648 9.79487 21.6117 9.20909L13.2279 2.68839Z" }]];

/** Close: Tabler's circle-x, as in storyForge's src/ui/kit/actionIcons.ts. */
const CIRCLE_X: IconNode = [
	["path", { d: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" }],
	["path", { d: "M10 10l4 4m0 -4l-4 4" }],
];

const ICONS = { "folder-filled": FOLDER_FILLED, chevron: CHEVRON, home: HOME, "in-main": IN_MAIN, "in-secondary": IN_SECONDARY, "folder-open": FOLDER_OPEN, "folder-plus": FOLDER_PLUS, pin: PIN, pinned: PIN_SOLID, favourite: FOLDER_HEART, unfavourite: FOLDER_HEART_FILLED, close: CIRCLE_X } satisfies Record<string, IconNode>;

const FILLED: ReadonlySet<string> = new Set(["folder-filled", "pinned", "home", "in-main", "in-secondary"]);

/** An icon in the current text colour. Decorative: the control it sits in carries the label. */
export function icon(name: keyof typeof ICONS, size = 16): SVGElement {
	const svg = createElement(ICONS[name], { width: size, height: size, "aria-hidden": "true", ...(FILLED.has(name) ? { fill: "currentColor", stroke: "none" } : {}) });
	svg.classList.add("sf-icon");
	return svg;
}
