/** The colour regions' starting values from Appendix A (decision 184), now Forge: Temper: the app's own defaults, which "Reset to Forge: Temper" returns to. */
export const DEFAULT_COLOURS: Readonly<Record<string, string>> = {
	"sur-panel-bg": "242422", "sur-editor-bg": "2b2e33", "sur-raised-bg": "44474c", "sur-raised-hvr": "515459",
	"dec-border": "5e6167", "dec-drag": "7b7d81", "dec-border-err": "ed8683",
	"txt-body": "bcaa8d", "txt-muted": "95979a", "txt-stats": "95979a", "txt-heading-sml": "bcaa8d", "txt-heading-lib": "bcaa8d", "txt-data-lbl": "95979a", "txt-data-val": "bcaa8d", "txt-placed": "d8bb78", "txt-unplaced": "d8bb78",
	"acc-base": "d8bb78", "txt-accent": "2b2e33", "txt-accent-sc": "44474c", "txt-accent-hst": "44474c", "acc-ring-fcs": "8ac66a", "acc-ring-heat": "d8bb78",
	"ntc-error": "4b302f", "ntc-error-edg": "ed8683", "ntc-warning": "43361f", "ntc-warning-edg": "e5ad45", "ntc-information": "253a4b", "ntc-information-edg": "79b5e5", "ntc-success": "2f3d28", "ntc-success-edg": "8ac66a",
	"sur-editor-sel": "29496f", "sur-editor-isl": "515459", "sur-editor-fmh": "515459", "sur-editor-fmh-edg": "95979a", "sur-editor-cmh": "515459", "sur-editor-cmh-edg": "e59e77",
	"txt-body-emp-bld": "e59e77", "txt-body-emp-itl": "e59e77", "txt-body-emp-bit": "e59e77",
	"sur-editor-note": "253a4b", "sur-editor-note-edg": "79b5e5", "sur-editor-tip": "2f3d28", "sur-editor-tip-edg": "8ac66a", "sur-editor-imp": "1d3f3b", "sur-editor-imp-edg": "42b9ad",
	"sur-editor-warn": "43361f", "sur-editor-warn-edg": "e5ad45", "sur-editor-cau": "4b302f", "sur-editor-cau-edg": "ed8683",
	"sur-editor-bqu": "2b2e33", "sur-editor-bqu-edg": "95979a", "sur-editor-cde": "44474c", "txt-link": "829fc4", "txt-table-hdr": "bcaa8d",
	"sur-button-std": "6c7075", "sur-button-dsb": "5e6167",
	"prg-track": "515459", "prg-fill": "87c0a6", "prg-over": "6ba38b", "prg-pattern": "87c0a6", "prg-on": "2b2e33",
	"dat-track": "515459", "dat-bar-chp": "829fc4", "dat-bar-chp-ovr": "6080a6", "dat-heat": "87c0a6", "dat-heat-loss": "7b7d81", "cov-empty": "515459", "cov-empty-icn": "242422",
	"cdx-main": "bcaa8d", "cdx-icons-rst": "7b7d81", "cdx-ring": "8ac66a",
};

/**
 * The built-in theme's links (decision 201): each region is linked to the built-in palette colour it is drawn from, by role (Appendix A's colour
 * names), not by matching a hex value. Every region has a palette colour behind it, so none of the built-in theme's rows reads "not from the palette".
 */
export const DEFAULT_LINKS: Readonly<Record<string, string>> = {
	"sur-panel-bg": "base-dk00", "sur-editor-bg": "ambient-dk00", "sur-raised-bg": "ambient-dk01", "sur-raised-hvr": "ambient-dk02",
	"dec-border": "ambient-dk03", "dec-drag": "ambient-dk05", "dec-border-err": "notification-error",
	"txt-body": "text-dk00", "txt-muted": "ambient-dk06", "txt-stats": "ambient-dk06", "txt-heading-sml": "text-dk00", "txt-heading-lib": "text-dk00", "txt-data-lbl": "ambient-dk06", "txt-data-val": "text-dk00", "txt-placed": "amber-an00", "txt-unplaced": "amber-an00",
	"acc-base": "amber-an00", "txt-accent": "ambient-dk00", "txt-accent-sc": "ambient-dk01", "txt-accent-hst": "ambient-dk01", "acc-ring-fcs": "notification-success", "acc-ring-heat": "amber-an00",
	"ntc-error": "notification-error_bg", "ntc-error-edg": "notification-error", "ntc-warning": "notification-warning_bg", "ntc-warning-edg": "notification-warning", "ntc-information": "notification-info_bg", "ntc-information-edg": "notification-info", "ntc-success": "notification-success_bg", "ntc-success-edg": "notification-success",
	"sur-editor-sel": "blue-sh05", "sur-editor-isl": "ambient-dk02", "sur-editor-fmh": "ambient-dk02", "sur-editor-fmh-edg": "ambient-dk06", "sur-editor-cmh": "ambient-dk02", "sur-editor-cmh-edg": "flash-a01",
	"txt-body-emp-bld": "flash-a01", "txt-body-emp-itl": "flash-a01", "txt-body-emp-bit": "flash-a01",
	"sur-editor-note": "notification-info_bg", "sur-editor-note-edg": "notification-info", "sur-editor-tip": "notification-success_bg", "sur-editor-tip-edg": "notification-success", "sur-editor-imp": "notification-important_bg", "sur-editor-imp-edg": "notification-important",
	"sur-editor-warn": "notification-warning_bg", "sur-editor-warn-edg": "notification-warning", "sur-editor-cau": "notification-error_bg", "sur-editor-cau-edg": "notification-error",
	"sur-editor-bqu": "ambient-dk00", "sur-editor-bqu-edg": "ambient-dk06", "sur-editor-cde": "ambient-dk01", "txt-link": "blue-an00", "txt-table-hdr": "text-dk00",
	"sur-button-std": "ambient-dk04", "sur-button-dsb": "ambient-dk03",
	"prg-track": "ambient-dk02", "prg-fill": "flash-b01", "prg-over": "flash-b02", "prg-pattern": "flash-b01", "prg-on": "ambient-dk00",
	"dat-track": "ambient-dk02", "dat-bar-chp": "blue-an00", "dat-bar-chp-ovr": "blue-sh01", "dat-heat": "flash-b01", "dat-heat-loss": "ambient-dk05", "cov-empty": "ambient-dk02", "cov-empty-icn": "base-dk00",
	"cdx-main": "text-dk00", "cdx-icons-rst": "ambient-dk05", "cdx-ring": "notification-success",
};
