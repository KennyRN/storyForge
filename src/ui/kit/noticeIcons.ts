import { NOTICE_PATHS as PATHS, type NoticeKind } from "../../../shared/editor/alertIcons";

/**
 * The four notice icons (Brief 17, decision 122): Tabler's filled icons, chosen by Kenny: **error** is `alert-triangle` (2.3), **warning** is
 * `alert-square-rounded` (2.15), **information** is `info-square-rounded` (2.2) and **success** is `square-rounded-check` (2.2) (MIT; `Icon Licences.md`).
 * Solid shapes on a 24 px grid, drawn in the notice's edge colour. Each has a name for the screen reader, so the kind is heard as well as seen.
 */
export type { NoticeKind };

/** The name the screen reader hears for each kind's icon. */
export const NOTICE_ICON_NAMES: Record<NoticeKind, string> = { error: "Error", warning: "Warning", information: "Information", success: "Done" };

/** A notice icon's path, for a picture that draws it its own way (the cover that can't be shown). */
export const noticePath = (kind: NoticeKind): string => PATHS[kind];

export function noticeIcon(kind: NoticeKind, size = 20): SVGElement {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("width", String(size));
	svg.setAttribute("height", String(size));
	svg.setAttribute("role", "img");
	svg.setAttribute("aria-label", NOTICE_ICON_NAMES[kind]);
	svg.classList.add("sf-notice-icon");
	const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
	path.setAttribute("d", PATHS[kind]);
	path.setAttribute("fill", "currentColor");
	svg.append(path);
	return svg;
}
