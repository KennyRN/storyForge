/** The character that `&copy;` names, or the text as written when it names none. */
export const entityText = (code: string): string => new DOMParser().parseFromString(code, "text/html").body.textContent || code;
