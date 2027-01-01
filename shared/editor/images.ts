import { WidgetType, type EditorView } from "@codemirror/view";
import { resolvePath } from "../pathRules";

/** Where an editor's pictures come from: the app reads them, as it alone knows the folder the text is in. */
export interface EditorImages {
	/** The URL of the picture at this target, as written in the text. Rejects with a reason in words when there is none to show. */
	load(target: string): Promise<string>;
}

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
export const IMAGE_MAX_BYTES = 25 * 1024 * 1024;

/** The folder-relative file an image's target names, for a text stored at `fromFile`. Throws, in words, for one that is never shown. */
export function imagePath(fromFile: string, target: string): string {
	const raw = target.trim().replace(/^<|>$/g, "");
	if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith("//")) throw new Error("pictures on the web aren't loaded");
	let path = raw.replace(/[#?].*$/, "");
	try {
		path = decodeURIComponent(path);
	} catch {
		/* as written */
	}
	const folder = fromFile.split("/").slice(0, -1).join("/");
	const at = resolvePath(path.startsWith("/") ? path.slice(1) : folder ? `${folder}/${path}` : path);
	if (!at) throw new Error("the picture is outside this folder");
	if (!TYPES[at.split(".").pop()!.toLowerCase()]) throw new Error("only PNG, JPEG, GIF and WebP pictures are shown");
	return at;
}

/** Pictures read once per editor and let go with it. */
export function imagesFrom(fromFile: string, read: (path: string) => Promise<Uint8Array>): EditorImages & { release(): void } {
	const urls = new Map<string, Promise<string>>();
	return {
		load(target) {
			let url = urls.get(target);
			if (!url) {
				url = (async () => {
					const path = imagePath(fromFile, target);
					const bytes = await read(path);
					return URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: TYPES[path.split(".").pop()!.toLowerCase()] }));
				})();
				urls.set(target, url);
				url.catch(() => urls.delete(target)); // it may be there next time
			}
			return url;
		},
		release() {
			for (const url of urls.values()) void url.then((u) => URL.revokeObjectURL(u), () => undefined);
			urls.clear();
		},
	};
}

/** The element for a picture: the picture once it is read, or its description and why it can't be shown. */
export function imageElement(images: EditorImages, target: string, alt: string, settled: () => void): HTMLElement {
	const host = document.createElement("span");
	host.className = "sf-image";
	const missing = (why: string): void => {
		host.classList.add("sf-image--missing");
		host.textContent = alt ? `${alt} (${why})` : why;
		settled();
	};
	images.load(target).then(
		(url) => {
			const img = document.createElement("img");
			img.alt = alt;
			img.draggable = false;
			img.addEventListener("load", settled);
			img.addEventListener("error", () => missing("the picture can't be read"));
			img.src = url;
			host.replaceChildren(img);
		},
		(e: unknown) => missing((e as { code?: string })?.code === "ENOENT" ? "there is no such picture" : ((e as Error)?.message ?? "the picture can't be read")),
	);
	return host;
}

export class ImageWidget extends WidgetType {
	constructor(
		private readonly images: EditorImages,
		private readonly target: string,
		private readonly alt: string,
	) {
		super();
	}
	eq(other: ImageWidget): boolean {
		return other.images === this.images && other.target === this.target && other.alt === this.alt;
	}
	toDOM(view: EditorView): HTMLElement {
		return imageElement(this.images, this.target, this.alt, () => view.requestMeasure());
	}
	ignoreEvent(): boolean {
		return false;
	}
}
