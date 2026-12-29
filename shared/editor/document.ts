/** Where an edit came from, as CodeMirror's user events say. An edit with no origin is treated as typing. */
export type EditOrigin = "type" | "delete" | "paste" | "drop" | "cut" | "undo" | "redo" | "other";

/** The document's text was replaced from outside the editor (a change on disk). */
export interface DocumentReload {
	/** The whole text now. */
	body: string;
	/** The one edit that turns the text the editor held into `body`, or null when it isn't known or they are equal. */
	edit: { from: number; to: number; insert: string } | null;
}

/**
 * What the editor needs from the app that owns a document: its text, a place to put the author's edits, and news of a reload.
 * How it is saved is the app's business (in storyForge it is a `ProseSession`). **One editor per document**: an editor isn't
 * told of another editor's typing, so two on one document would overwrite each other.
 */
export interface EditorDocument {
	readonly body: string;
	setBody(body: string, origin: EditOrigin): void;
	/** Returns the function that stops listening. */
	onReload(listener: (reload: DocumentReload) => void): () => void;
}
