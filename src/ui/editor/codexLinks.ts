import { classifyLinkTarget, codexLinkMarkdown, LINK_TOOLTIPS, suggestCodexEntries, type CodexLinkEntry, type LinkWorld } from "../../core/codexLinks";
import { imagesFrom } from "../../../shared/editor/images";
import type { EditorLinks } from "../../../shared/editor/links";

/**
 * storyForge's links in the shared editor (Brief 20, decisions 151 and 157): `[[` offers the Codex entries and writes a complete GFM link
 * (`[Jane Harbour](../../Codex/Jane%20Harbour.md)`); a link whose target is a Codex entry is live and every other link is muted with a
 * tooltip saying why.
 */
export interface CodexLinkSource {
	/** The project-relative file this text is stored in: a link is relative to it. */
	fromFile: string;
	entries(): readonly CodexLinkEntry[];
	world(): LinkWorld;
	/** Opens a Codex entry: in the context panel on the storytelling side, in the Codex tab on the library side. */
	open(path: string): void;
	/** A picture in the project. */
	readImage(path: string): Promise<Uint8Array>;
	/** False where no Codex entry may be opened (Tweaks 1 part 2, §2: the novel, series and archive pages): links are dressed as links but inert. */
	live: boolean;
}

/** The links of one of storyForge's editors, and the Codex behind them (the right-click menu reads that; the shared editor doesn't know it). */
export interface CodexLinks extends EditorLinks {
	source: CodexLinkSource;
}

export function codexEditorLinks(source: CodexLinkSource): CodexLinks {
	const classify = (target: string) => classifyLinkTarget(source.fromFile, target, source.world());
	return {
		source,
		images: imagesFrom(source.fromFile, (path) => source.readImage(path)),
		listLabel: "Codex entries",
		suggest: (query) =>
			suggestCodexEntries(source.entries(), query).map((s) => ({
				label: s.entry.name,
				hint: s.alias ? `alias: ${s.alias}` : "Codex",
				insert: codexLinkMarkdown(source.fromFile, s.entry.path, s.text),
			})),
		...(source.live
			? {
					look: (raw: string) => {
						const target = classify(raw);
						if (target.kind !== "codex") return { kind: "muted" as const, title: LINK_TOOLTIPS[target.kind] };
						return { kind: "live" as const, attrs: { "data-codex-path": target.path }, ...(target.archived ? { title: "an archived entry: it opens read-only" } : {}) };
					},
				}
			: {}),
		open: (raw) => {
			if (!source.live) return;
			const target = classify(raw);
			if (target.kind === "codex") source.open(target.path);
		},
	};
}
