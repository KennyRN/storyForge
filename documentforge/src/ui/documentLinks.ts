import { imagesFrom } from "../../../shared/editor/images";
import type { EditorLinks } from "../../../shared/editor/links";
import { shortcutText } from "../../../shared/editor/contextMenuPlan";
import { isWindows } from "../../../shared/editor/platform";
import { foldKey, resolvePath } from "../../../shared/pathRules";

export interface DocumentLinkSource {
	/** The document the text is in: a link is relative to it. */
	fromFile: string;
	documents(): readonly { path: string; kind: "file" | "folder" }[];
	readImage(path: string): Promise<Uint8Array>;
	openDocument(path: string): void;
	openWeb(url: string): void;
}

const web = (target: string): string | null => {
	const t = target.replace(/^<|>$/g, "");
	return /^(https?:\/\/|mailto:)\S+$/i.test(t) ? t : null;
};

/** The notebook's document a link's target names, or null. */
export function linkedDocument(source: Pick<DocumentLinkSource, "fromFile" | "documents">, target: string): string | null {
	let path = target.replace(/^<|>$/g, "").replace(/[#?].*$/, "");
	if (!path || /^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith("//")) return null;
	try {
		path = decodeURIComponent(path);
	} catch {
		/* as written */
	}
	const folder = source.fromFile.split("/").slice(0, -1).join("/");
	const at = resolvePath(path.startsWith("/") ? path.slice(1) : folder ? `${folder}/${path}` : path);
	if (!at) return null;
	return source.documents().find((e) => e.kind === "file" && foldKey(e.path) === foldKey(at))?.path ?? null;
}

/** documentForge's links in the shared editor: to the notebook's other documents, to web pages and email addresses, and its pictures. */
export function documentLinks(source: DocumentLinkSource): EditorLinks & { images: { release(): void } } {
	const how = `${shortcutText("⌘", isWindows)}${isWindows ? "" : "-"}click to open`;
	return {
		listLabel: "Documents",
		suggest: () => [],
		images: imagesFrom(source.fromFile, (path) => source.readImage(path)),
		look: (target) => (web(target) || linkedDocument(source, target) ? { kind: "live", title: how } : { kind: "muted", title: "no such document in this notebook" }),
		open: (target) => {
			const url = web(target);
			const path = url ? null : linkedDocument(source, target);
			if (url) source.openWeb(url);
			else if (path) source.openDocument(path);
		},
	};
}
