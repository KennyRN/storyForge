import { setDialogFallback } from "../../../shared/kit/dialog";

export * from "../../../shared/kit/dialog";

/** Where focus goes when the opener is gone: the chapter editor on the storytelling side, the left panel's list on the library side. */
function fallbackTarget(): HTMLElement | null {
	const left = document.querySelector<HTMLElement>(".sf-left");
	if (left?.dataset.face === "storyforge") return left.querySelector<HTMLElement>('[tabindex="0"], button:not([tabindex="-1"])');
	return document.querySelector<HTMLElement>(".sf-slot--centre .cm-content") ?? left?.querySelector<HTMLElement>('[tabindex="0"], button') ?? null;
}
setDialogFallback(fallbackTarget);
