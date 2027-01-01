import { button } from "../../../shared/kit/button";
import { openDialog } from "../../../shared/kit/dialog";
import { el, fill } from "../../../shared/kit/dom";
import { icon } from "./icons";

/** A pinned notebook, as the shell lists it. The window names one by its place in the list, never by its path. */
export interface PinnedNotebook {
	/** What the app calls it. */
	name: string;
	/** The folder's own name. */
	folder: string;
	/** Where it is, for display. */
	place: string;
	/** The open notebook it is, if it is open. */
	notebook: number | null;
}

export interface PinnedHooks {
	list(): readonly PinnedNotebook[];
	rename(index: number, name: string): Promise<void>;
	unpin(index: number): Promise<void>;
	/** Pins a folder from the picker. */
	add(): Promise<void>;
}

/** The pinned notebooks: what each is called in the app, and where it is. */
export function openPinnedDialog(hooks: PinnedHooks): void {
	const body = el("div", { class: "df-pinned" });
	let busy = false; // a second press before the list is drawn again would take off the next one
	const change = (act: () => Promise<void>) => async (): Promise<void> => {
		if (busy) return;
		busy = true;
		try {
			await act();
		} finally {
			busy = false;
			draw();
		}
	};
	const row = (p: PinnedNotebook, i: number): HTMLElement => {
		const name = el("input", { class: "df-field", attrs: { type: "text", "aria-label": `Name of ${p.folder}`, maxlength: "80", placeholder: p.folder, spellcheck: "false" } });
		name.value = p.name;
		const keep = (): void => {
			if (name.value === hooks.list()[i]?.name) return;
			void hooks.rename(i, name.value).then(() => (name.value = hooks.list()[i]?.name ?? name.value)); // cleared, it is the folder's name again
		};
		name.addEventListener("change", keep);
		name.addEventListener("keydown", (e) => e.key === "Enter" && keep());
		return el("li", { class: "df-pinned-row" }, el("div", { class: "df-pinned-text" }, name, el("span", { class: "df-pinned-place sf-muted", text: p.place, attrs: { title: p.place } })), button({ iconElement: icon("unpin"), tooltip: `Unpin ${p.name}`, onClick: () => void change(() => hooks.unpin(i))() }));
	};
	const draw = (): void => {
		const list = hooks.list();
		fill(
			body,
			el("h2", { class: "df-pinned-title", text: "Pinned Notebooks" }),
			el("p", { class: "sf-muted", text: list.length ? "The names are only used in documentForge. Your folders keep their own." : "Pin the folders you use often, and they are in the list under every notebook's name." }),
			el("ul", { class: "df-pinned-list" }, ...list.map(row)),
			button({ label: "Pin a Folder…", onClick: () => void change(hooks.add)() }),
		);
	};
	draw();
	openDialog({ key: "pinned", title: "Pinned Notebooks", body, buttons: [{ label: "Done", kind: "primary" }], focus: (panel) => panel.querySelector<HTMLElement>(".sf-button--primary") });
}
