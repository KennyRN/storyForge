import type { IdeasLocation } from "../../app/ideas";
import { attachTooltip } from "../../../shared/kit/tooltip";
import { el, fill } from "../kit/dom";
import type { AppModel } from "../model";
import { shownPath } from "../screens/projectCards";
import { ideasIcon } from "./ideasIcons";
import { IDEAS_NAME } from "./ideasName";

/**
 * The start screen's Ideas card (docs/ideas.md): it opens Ideas, and its last line says where the ideas are kept. That line is a
 * button of its own, to change it. Returns what to call when the screen goes.
 */
export function mountIdeasCard(host: HTMLElement, model: AppModel): () => void {
	let gone = false;
	const draw = (at: IdeasLocation | null): void => {
		const missing = at !== null && !at.found;
		const open = el(
			"button",
			{ class: "sf-ideas-open", attrs: { type: "button", "aria-label": missing ? `${IDEAS_NAME}, Not found` : IDEAS_NAME, "aria-disabled": String(missing) }, on: { click: () => void (missing || model.openIdeas()) } },
			el("span", { class: "sf-ideas-image" }, ideasIcon("bulb", "45%")),
			el("span", { class: "sf-ideas-name", text: IDEAS_NAME }),
		);
		const location = el("button", { class: "sf-ideas-location", text: at ? shownPath(at.display) : "Choose a Folder…", attrs: { type: "button", "aria-label": at ? `Change Location: ${at.display}` : "Choose a Folder" }, on: { click: () => void (at ? model.changeIdeasLocation() : model.openIdeas()) } });
		if (at) attachTooltip(location, `Change Location. Now ${at.display}. Your ideas aren’t moved.`);
		const focused = host.contains(document.activeElement) ? document.activeElement!.className : null;
		fill(host, el("div", { class: `sf-ideas-card${missing ? " is-unavailable" : ""}`, attrs: { role: "group", "aria-label": IDEAS_NAME } }, open, location, missing ? el("span", { class: "sf-ideas-state", text: "Not found" }) : null));
		if (focused) host.querySelector<HTMLElement>(`.${focused}`)?.focus();
	};
	const refresh = async (): Promise<void> => {
		const at = await model.controller.ideas.location().catch(() => null);
		if (!gone) draw(at);
	};
	draw(null);
	const off = model.subscribe("recent", () => void refresh());
	void refresh();
	return () => {
		gone = true;
		off();
	};
}
