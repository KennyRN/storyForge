/**
 * The stage a component is on. While the theme mode is open there are two on the page: the real window's, hidden and inert, and the theme mode's over the
 * sample project. Whatever lines up with another pane looks it up here, never across the whole page, so neither ever measures the other (Brief 27 §8).
 */
export const stageOf = (host: Element): ParentNode => host.closest(".sf-stage") ?? document;

/** Where a context panel finds the central pane it lines up with, or null when it doesn't line up with one: in the theme mode it is a card above the controls. */
export const centralOf = (host: Element): ParentNode | null => (host.closest("[data-resting-grid='off']") ? null : stageOf(host));
