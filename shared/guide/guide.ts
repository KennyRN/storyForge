import { editorLinks } from "../editor/links";
import { mountReadOnlyEditor } from "../editor/editor";
import { el } from "../kit/dom";
import { bringForward, openDialog } from "../kit/dialog";
import text from "./formatting-guide.md?raw";

const KEY = "formatting-guide";

/**
 * Help ▸ Formatting Guide, the same in both apps: what can be typed and what it looks like, in the editor itself, so the guide can't
 * say one thing and the editor do another. It is read-only and belongs to no folder.
 */
export function openFormattingGuide(): void {
	if (bringForward(KEY)) return;
	const host = el("div", { class: "sf-editor sf-guide" });
	// Its links are examples: only those to its own headings go anywhere.
	const mounted = mountReadOnlyEditor(host, text, { extras: [editorLinks({ listLabel: "", suggest: () => [], look: () => ({ kind: "live" }), open: () => undefined }, null)] });
	openDialog({ title: "Formatting Guide", key: KEY, body: host, buttons: [{ label: "Done", kind: "primary" }], onClose: () => mounted.destroy() });
}
