/**
 * Recovery files: text that can't be saved safely is never lost. Create-only: a name clash gets ` 2`, ` 3`... (decided by
 * the exclusive create, not by looking first). If the write fails the caller is told and the text stays where it was.
 */
export type RecoveryResult = { ok: true; path: string } | { ok: false; error: Error };

const pad = (n: number) => String(n).padStart(2, "0");

/** `yyyy-mm-dd hhmmss` in local time. */
export function recoveryStamp(now: Date): string {
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

export const safeName = (name: string) => name.replace(/[\\/:*?"<>|]/g, "-");

/** `<folder>/<name> <stamp>.md`, or `<name> <stamp> <n>.md` for n >= 2. */
export function recoveryName(folder: string, name: string, now: Date, n: number): string {
	return `${folder}/${safeName(name)} ${recoveryStamp(now)}${n > 1 ? ` ${n}` : ""}.md`;
}

/**
 * Makes the first free `candidate(n)`. `create` must fail when the file exists, and `isTaken` says that was why.
 * Returns the path; never overwrites.
 */
export async function createFirstFree(candidate: (n: number) => string, create: (path: string) => Promise<void>, isTaken: (error: unknown) => boolean): Promise<RecoveryResult> {
	try {
		for (let n = 1; n < 10_000; n++) {
			const path = candidate(n);
			try {
				await create(path);
			} catch (err) {
				if (isTaken(err)) continue;
				throw err;
			}
			return { ok: true, path };
		}
		throw new Error("no free recovery file name");
	} catch (err) {
		return { ok: false, error: err instanceof Error ? err : new Error(String(err)) };
	}
}
