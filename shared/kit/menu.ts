import { el } from "./dom";
import { attachTooltip, hideTooltip } from "./tooltip";

export interface MenuItem {
	label?: string;
	onSelect?: () => void | Promise<void>;
	disabled?: boolean;
	/** A gap with no line between groups, as in the Navigate menu. */
	gap?: boolean;
	/** The key shown at the row's right, already in the platform's form. */
	shortcut?: string;
	/** A tick before the label when on; undefined for a row that has none. */
	checked?: boolean;
	/** A line of information that can't be chosen or focused. */
	quiet?: boolean;
	/** Drawn in place of the label, which becomes the tooltip and the accessible name. Such items next to each other stand side by side. */
	iconElement?: SVGElement;
	/** A submenu, opened with Right or a click and closed with Left or Escape. */
	submenu?: MenuItem[];
	/** Why a greyed row is greyed. */
	title?: string;
}

/** The next enabled, choosable index from `from` in direction `dir`, wrapping; -1 if there is none. */
export function nextEnabledIndex(items: readonly MenuItem[], from: number, dir: 1 | -1): number {
	const n = items.length;
	for (let step = 1; step <= n; step++) {
		const i = (((from + dir * step) % n) + n) % n;
		const item = items[i];
		if (!item.gap && !item.quiet && !item.disabled) return i;
	}
	return -1;
}

let open: { close: () => void } | null = null;

/** Fits a menu inside the window beside `at`, flipping a submenu to the left of its parent when there is no room on the right. */
function place(menu: HTMLElement, at: { x: number; y: number; rightAligned?: boolean }, flipTo?: number): void {
	const r = menu.getBoundingClientRect();
	let x = at.rightAligned ? at.x - r.width : at.x;
	if (flipTo !== undefined && x + r.width > window.innerWidth - 4) x = flipTo - r.width;
	menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - r.width - 4))}px`;
	menu.style.top = `${Math.max(4, Math.min(at.y, window.innerHeight - r.height - 4))}px`;
}

/** A context menu or small picker drawn in the page. Arrow keys move, Enter selects, Escape closes; focus returns to where it was. */
export function showMenu(items: MenuItem[], at: { x: number; y: number; /** `x` is the menu's right edge. */ rightAligned?: boolean }, options: { label?: string; returnTo?: HTMLElement | null; /** The menu has gone, by any route. */ onClose?: () => void } = {}): void {
	open?.close();
	const returnTo = options.returnTo === undefined ? (document.activeElement as HTMLElement | null) : options.returnTo;
	const menus: HTMLElement[] = [];

	const close = (): void => {
		for (const m of menus) m.remove();
		hideTooltip();
		document.removeEventListener("pointerdown", onOutside, true);
		window.removeEventListener("blur", close);
		open = null;
		options.onClose?.();
		returnTo?.focus?.();
	};
	const onOutside = (e: Event): void => {
		if (!menus.some((m) => m.contains(e.target as Node))) close();
	};
	const choose = (item: MenuItem): void => {
		if (item.disabled || item.quiet || item.gap) return;
		close();
		void item.onSelect?.();
	};

	/** Builds one level. `parentRow` is the row a submenu hangs from. */
	const build = (list: MenuItem[], parent: { menu: HTMLElement; row: HTMLElement } | null): { menu: HTMLElement; focusRow: (i: number) => void } => {
		const rows: (HTMLElement | null)[] = [];
		const menu = el("div", { class: "sf-menu", attrs: { role: "menu", tabindex: "-1", ...(options.label ? { "aria-label": options.label } : {}) } });
		let current = -1;
		let sub: { menu: HTMLElement; of: number } | null = null;
		const closeSub = (): void => {
			if (!sub) return;
			sub.menu.remove();
			menus.splice(menus.indexOf(sub.menu), 1);
			sub = null;
		};
		const focusRow = (i: number): void => {
			if (i < 0) return;
			current = i;
			rows[i]?.focus();
		};
		const openSub = (i: number, focusFirst: boolean): void => {
			const item = list[i];
			const row = rows[i];
			if (!item.submenu || !row || item.disabled) return;
			closeSub();
			const child = build(item.submenu, { menu, row });
			sub = { menu: child.menu, of: i };
			const rr = row.getBoundingClientRect();
			document.body.append(child.menu);
			menus.push(child.menu);
			// Beside a row; below an icon, which has others beside it.
			if (item.iconElement) place(child.menu, { x: rr.left, y: rr.bottom + 9 });
			else place(child.menu, { x: rr.right - 2, y: rr.top - 6 }, rr.left + 2);
			if (focusFirst) child.focusRow(nextEnabledIndex(item.submenu, -1, 1));
		};

		const anyRich = list.some((x) => x.shortcut !== undefined || x.checked !== undefined || x.submenu !== undefined);
		list.forEach((item, i) => {
			if (item.gap) {
				menu.append(el("div", { class: "sf-menu-gap", attrs: { role: "separator", "aria-hidden": "true" } }));
				rows.push(null);
				return;
			}
			if (item.quiet) {
				menu.append(el("div", { class: `sf-menu-quiet${anyRich ? " sf-menu-quiet--indented" : ""}`, text: item.label ?? "", attrs: { role: "status" } }));
				rows.push(null);
				return;
			}
			if (item.iconElement) {
				const b = el("button", { class: "sf-menu-item sf-menu-item--icon", attrs: { role: "menuitem", type: "button", tabindex: "-1", "aria-label": item.label ?? "", ...(item.submenu ? { "aria-haspopup": "menu" } : {}) }, on: { click: () => (item.submenu ? openSub(i, false) : choose(item)), mouseenter: () => sub?.of !== i && closeSub() } }, item.iconElement);
				if (item.disabled) b.setAttribute("aria-disabled", "true");
				attachTooltip(b, item.label ?? "");
				menu.append(b);
				rows.push(b);
				return;
			}
			const rich = anyRich || item.shortcut !== undefined || item.checked !== undefined || item.submenu !== undefined;
			const row = el("button", { class: `sf-menu-item${rich ? " sf-menu-item--rich" : ""}`, ...(rich ? {} : { text: item.label ?? "" }), attrs: { role: item.checked !== undefined ? "menuitemcheckbox" : "menuitem", type: "button", tabindex: "-1", ...(item.checked !== undefined ? { "aria-checked": String(item.checked) } : {}), ...(item.submenu ? { "aria-haspopup": "menu" } : {}), ...(item.title ? { title: item.title } : {}) }, on: { click: () => (item.submenu ? openSub(i, false) : choose(item)), mouseenter: () => (item.submenu ? openSub(i, false) : closeSub()) } });
			if (rich) {
				row.append(el("span", { class: "sf-menu-tick", text: item.checked ? "✓" : "", attrs: { "aria-hidden": "true" } }), el("span", { class: "sf-menu-label", text: item.label ?? "" }), el("span", { class: "sf-menu-key", text: item.submenu ? "›" : (item.shortcut ?? ""), attrs: { "aria-hidden": "true" } }));
			}
			if (item.disabled) row.setAttribute("aria-disabled", "true");
			menu.append(row);
			rows.push(row);
		});

		menu.addEventListener("keydown", (e) => {
			const key = e.key;
			if (key === "ArrowDown") focusRow(nextEnabledIndex(list, current, 1));
			else if (key === "ArrowUp") focusRow(nextEnabledIndex(list, current === -1 ? 0 : current, -1));
			else if (key === "Home") focusRow(nextEnabledIndex(list, -1, 1));
			else if (key === "End") focusRow(nextEnabledIndex(list, 0, -1));
			else if ((key === "ArrowRight" || key === "ArrowLeft") && list[current]?.iconElement && list[current + (key === "ArrowRight" ? 1 : -1)]?.iconElement) focusRow(nextEnabledIndex(list, current, key === "ArrowRight" ? 1 : -1));
			else if (key === "ArrowRight" && current >= 0 && list[current].submenu) openSub(current, true);
			else if ((key === "ArrowLeft" || key === "Escape") && parent) {
				// One level at a time: a submenu closes back to its row.
				e.preventDefault();
				e.stopPropagation();
				menu.remove();
				menus.splice(menus.indexOf(menu), 1);
				parent.row.focus();
				return;
			} else if ((key === "Enter" || key === " ") && current >= 0) {
				if (list[current].submenu) openSub(current, true);
				else choose(list[current]);
			} else if (key === "Escape" || key === "Tab") close();
			else return;
			e.preventDefault();
			e.stopPropagation();
		});
		return { menu, focusRow };
	};

	const top = build(items, null);
	document.body.append(top.menu);
	menus.push(top.menu);
	place(top.menu, at);
	document.addEventListener("pointerdown", onOutside, true);
	window.addEventListener("blur", close);
	open = { close };
	top.focusRow(nextEnabledIndex(items, -1, 1));
}

/** Opens a menu at a mouse event, or below an element for the keyboard. */
export function menuPoint(source: MouseEvent | HTMLElement): { x: number; y: number } {
	if (source instanceof MouseEvent) return { x: source.clientX, y: source.clientY };
	const r = source.getBoundingClientRect();
	return { x: r.left, y: r.bottom };
}
