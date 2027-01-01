import { button } from "../../../shared/kit/button";
import { openDialog } from "../../../shared/kit/dialog";
import { el, fill } from "../../../shared/kit/dom";
import { icon } from "./icons";

/** A favourite notebook, as the shell lists it. The window names one by its place in the list, never by its path. */
export interface FavouriteNotebook {
	/** What the app calls it. */
	name: string;
	/** The folder's own name. */
	folder: string;
	/** Where it is, for display. */
	place: string;
	/** The open notebook it is, if it is open. */
	notebook: number | null;
}

export interface FavouriteHooks {
	list(): readonly FavouriteNotebook[];
	/** The open notebooks that are not favourites. */
	others(): { name: string; place: string; add(): Promise<void> }[];
	rename(index: number, name: string): Promise<void>;
	remove(index: number): Promise<void>;
	/** Adds a folder from the picker. */
	add(): Promise<void>;
}

/** The favourite notebooks: what each is called in the app, and where it is. */
export function openFavouritesDialog(hooks: FavouriteHooks): void {
	const body = el("div", { class: "df-favourites" });
	const hoverIcon = (of: "favourite" | "unfavourite", tooltip: string, onClick: () => void): HTMLElement => {
		const b = button({ iconElement: icon(of, 24), tooltip, onClick });
		b.classList.add("df-hover-icon");
		return b;
	};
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
	const row = (p: FavouriteNotebook, i: number): HTMLElement => {
		const name = el("input", { class: "df-field", attrs: { type: "text", "aria-label": `Name of ${p.folder}`, maxlength: "80", placeholder: p.folder, spellcheck: "false" } });
		name.value = p.name;
		const keep = (): void => {
			if (name.value === hooks.list()[i]?.name) return;
			void hooks.rename(i, name.value).then(() => (name.value = hooks.list()[i]?.name ?? name.value)); // cleared, it is the folder's name again
		};
		name.addEventListener("change", keep);
		name.addEventListener("keydown", (e) => e.key === "Enter" && keep());
		return el("li", { class: "df-favourites-row" }, el("div", { class: "df-favourites-text" }, name, el("span", { class: "df-favourites-place sf-muted", text: p.place, attrs: { title: p.place } })), hoverIcon("unfavourite", `Remove ${p.name} from Favourites`, () => void change(() => hooks.remove(i))()));
	};
	/** An open notebook that could be a favourite. */
	const open = (b: ReturnType<FavouriteHooks["others"]>[number]): HTMLElement =>
		el("li", { class: "df-favourites-row" }, el("div", { class: "df-favourites-text" }, el("span", { class: "df-favourites-open", text: b.name }), el("span", { class: "df-favourites-place sf-muted", text: b.place, attrs: { title: b.place } })), hoverIcon("favourite", `Add ${b.name} to Favourites`, () => void change(b.add)()));
	const draw = (): void => {
		const [list, others] = [hooks.list(), hooks.others()];
		fill(
			body,
			el("h2", { class: "df-favourites-title", text: "Favourite Notebooks" }),
			el("p", { class: "sf-muted", text: list.length ? "The names are only used in documentForge. Your folders keep their own." : "Add the folders you use often, and they are in the list under every notebook's name." }),
			el("ul", { class: "df-favourites-list" }, ...list.map(row)),
			...(others.length ? [el("h3", { class: "df-favourites-title", text: "Open, Not Favourites" }), el("ul", { class: "df-favourites-list" }, ...others.map(open))] : []),
			button({ label: "Add a Folder…", onClick: () => void change(hooks.add)() }),
		);
	};
	draw();
	openDialog({ key: "favourites", title: "Favourite Notebooks", body, buttons: [{ label: "Done", kind: "primary" }], focus: (panel) => panel.querySelector<HTMLElement>(".sf-button--primary") });
}
