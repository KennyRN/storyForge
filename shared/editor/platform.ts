/** Which system the window runs on (Brief 22). The Mac is the default; only Windows differs. */
export const isWindows: boolean = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);

/** The "primary" modifier of a click: ⌘ on the Mac, Ctrl on Windows. */
export const primaryModifier = (event: { metaKey: boolean; ctrlKey: boolean }): boolean => (isWindows ? event.ctrlKey : event.metaKey);
