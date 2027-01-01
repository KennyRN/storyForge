/**
 * The write guards for an ordinary folder of markdown files: documentForge's, and Story Studio's for an ideas folder. The Rust twin
 * is `src-tauri/fs/src/folder_guard.rs`: both must give every row of `test/guard-spec/folder-guard.json` and `ideas-guard.json` its
 * expected result.
 *
 * In documentForge two things may be written, and nothing else: the text of a markdown document that already exists, and a new
 * recovery file. In an ideas folder a new document may be made as well.
 */
import { isHiddenPath, resolvePath } from "../pathRules";

/** Where text that can't be saved safely is kept, inside the folder. Create-only: nothing in it is ever edited or overwritten. */
export const RECOVERY_ROOT = "_df-recovery";
/** storyForge's own data, in case the folder is a storyForge project: documentForge leaves it alone. */
const STORYFORGE_ROOTS = ["_backstage", "_sf-backup"];
/** Other people's documents, installed by a tool: neither listed nor edited. */
const INSTALLED = "node_modules";

export type FolderOp = { op: "prose-write" | "recovery-create" | "create-file"; path: string };

/** Whether the name is a markdown document's. */
export const isDocumentName = (name: string): boolean => /\.(md|markdown)$/i.test(name);

/** Why the document at `path` may not be edited, or null when it may. */
export function editRefusal(path: string): string | null {
	const p = resolvePath(path);
	if (!p) return `"${path}" is not a safe relative path`;
	const segments = p.toLowerCase().split("/");
	if (isHiddenPath(p) || segments.includes(INSTALLED)) return "hidden files and node_modules are left alone";
	if (segments[0] === RECOVERY_ROOT) return "recovery files are kept as they are";
	if (STORYFORGE_ROOTS.includes(segments[0])) return "Story Studio's own data is left alone";
	if (!isDocumentName(p)) return "only markdown documents (.md and .markdown) are edited";
	return null;
}

/** Why the operation is refused, or null when it is allowed. */
export function checkFolderGuard(op: FolderOp): string | null {
	if (op.op === "prose-write") return editRefusal(op.path);
	if (op.op !== "recovery-create") return "documentForge only saves documents and creates recovery files";
	const p = resolvePath(op.path);
	if (p === null) return `"${op.path}" is not a safe relative path`;
	return p.startsWith(`${RECOVERY_ROOT}/`) && /\.md$/i.test(p) && !isHiddenPath(p) ? null : `recovery files are ${RECOVERY_ROOT}/<name>.md`;
}

/** An ideas folder's rules: documentForge's, and a new document (`.md` only) wherever one could be edited. */
export function checkIdeasGuard(op: FolderOp): string | null {
	if (op.op !== "create-file") return checkFolderGuard(op);
	return editRefusal(op.path) ?? (/\.md$/i.test(op.path) ? null : "a new idea is an .md file");
}
