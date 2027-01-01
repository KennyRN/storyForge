import type { SaveResult } from "../../core/proseWriter";
import * as shared from "../../../shared/saving/saveNotices";
import type { NoticeInput } from "../kit/notices";

export { troubleKeys, type SaveOutcomeNotices } from "../../../shared/saving/saveNotices";
/** What a notice needs from the window: how to show a file in Finder. The app's name is filled in here. */
export type NoticeContext = Omit<shared.NoticeContext, "appName">;

const appName = "Story Studio";
export const noticesForSave = (result: SaveResult, ctx: NoticeContext): shared.SaveOutcomeNotices => shared.noticesForSave(result, { ...ctx, appName });
export const noticeForOutsideChange = (path: string, recoveryPath: string, ctx: NoticeContext): NoticeInput => shared.noticeForOutsideChange(path, recoveryPath, { ...ctx, appName });

/**
 * The banner above a read-only editor, from the writer's reason, as a notice of its kind (decision 122): the newer-format, archived and read-only states are
 * warnings (you were stopped; nothing is lost), "Downloading from iCloud…" is information.
 */
export type BannerKind = "warning" | "information";
export interface Banner {
	text: string;
	kind: BannerKind;
}
export function readOnlyBanner(reason: string): Banner {
	if (/newer Story Studio/i.test(reason)) return { text: "This project was made by a newer Story Studio. Update the app to edit it.", kind: "warning" };
	if (/archived/i.test(reason)) return { text: "Archived. Unarchive it to edit.", kind: "warning" };
	if (/icloud/i.test(reason)) return { text: "Downloading from iCloud…", kind: "information" };
	return { text: `Read-only: ${reason}`, kind: "warning" };
}
