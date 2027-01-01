/** The icons the file tree and the panels are drawn with. Each app draws its own set. */
export type WorkspaceIconName = "chevron" | "document" | "folder" | "folder-open" | "secondary" | "close";
export type WorkspaceIcon = (name: WorkspaceIconName, size?: number) => SVGElement;
