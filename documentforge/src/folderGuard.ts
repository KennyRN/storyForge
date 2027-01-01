/**
 * documentForge's write guard, for an ordinary folder of markdown files. The Rust twin is `src-tauri/fs/src/folder_guard.rs`: both
 * must give every row of `test/guard-spec/folder-guard.json` its expected result.
 *
 * Three things may be written, and nothing else: the text of a markdown document that already exists, a new recovery file, and a new
 * document or folder the author asked for, under a name that is free.
 */
import { isHiddenPath, resolvePath } from "../../shared/pathRules";

/** Where text that can't be saved safely is kept, inside the folder. Create-only: nothing in it is ever edited or overwritten. */
export const RECOVERY_ROOT = "_df-recovery";
/** storyForge's own data, in case the folder is a storyForge project: documentForge leaves it alone. */
const STORYFORGE_ROOTS = ["_backstage", "_sf-backup"];
/** Other people's documents, installed by a tool: neither listed nor edited. */
const INSTALLED = "node_modules";

export type FolderOp = { op: "prose-write" | "recovery-create" | "new-document" | "new-folder"; path: string };

/** Whether the name is a markdown document's. */
export const isDocumentName = (name: string): boolean => /\.(md|markdown)$/i.test(name);

/** Why nothing may be made or edited at `path`, or null where it is the author's own part of the folder. */
function ownRefusal(path: string): string | null {
	const p = resolvePath(path);
	if (!p) return `"${path}" is not a safe relative path`;
	const segments = p.toLowerCase().split("/");
	if (isHiddenPath(p) || segments.includes(INSTALLED)) return "hidden files and node_modules are left alone";
	if (segments[0] === RECOVERY_ROOT) return "recovery files are kept as they are";
	if (STORYFORGE_ROOTS.includes(segments[0])) return "storyForge's own data is left alone";
	return null;
}

/** Why the document at `path` may not be edited, or null when it may. */
export function editRefusal(path: string): string | null {
	return ownRefusal(path) ?? (isDocumentName(resolvePath(path)!) ? null : "only markdown documents (.md and .markdown) are edited");
}

/** Why the operation is refused, or null when it is allowed. */
export function checkFolderGuard(op: FolderOp): string | null {
	if (op.op === "prose-write" || op.op === "new-document") return editRefusal(op.path);
	if (op.op === "new-folder") return ownRefusal(op.path);
	if (op.op !== "recovery-create") return "documentForge only saves documents, and creates documents, folders and recovery files";
	const p = resolvePath(op.path);
	if (p === null) return `"${op.path}" is not a safe relative path`;
	return p.startsWith(`${RECOVERY_ROOT}/`) && /\.md$/i.test(p) && !isHiddenPath(p) ? null : `recovery files are ${RECOVERY_ROOT}/<name>.md`;
}
