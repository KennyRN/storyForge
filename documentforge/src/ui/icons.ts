import { ChevronRight, createElement, FileText, Folder, FolderOpen, type IconNode, PanelRight, X } from "lucide";

/** Lucide icons (ISC; see Icon Licences.md). Importing only these keeps the bundle to them. */
const ICONS = { chevron: ChevronRight, document: FileText, folder: Folder, "folder-open": FolderOpen, secondary: PanelRight, close: X } satisfies Record<string, IconNode>;

/** An icon in the current text colour. Decorative: the control it sits in carries the label. */
export function icon(name: keyof typeof ICONS, size = 16): SVGElement {
	const svg = createElement(ICONS[name], { width: size, height: size, "aria-hidden": "true" });
	svg.classList.add("sf-icon");
	return svg;
}
