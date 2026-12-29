import { isWindows } from "../../shared/editor/platform";

/** The last part of a folder path, whichever separator it uses (a Windows project root has backslashes). */
export const folderName = (path: string): string => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

if (typeof document !== "undefined") document.documentElement.dataset.platform = isWindows ? "windows" : "mac";
