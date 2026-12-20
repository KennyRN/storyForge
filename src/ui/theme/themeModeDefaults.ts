/** The colour regions' starting values from Appendix A (decision 184): the app's own defaults, which "Reset to Everforest Soft Dark" returns to. */
export const DEFAULT_COLOURS: Readonly<Record<string, string>> = {
	"sur-panel-bg": "293136", "sur-editor-bg": "333c43", "sur-raised-bg": "3a464c", "sur-raised-hvr": "434f55",
	"dec-border": "4d5960", "dec-drag": "7a8478", "dec-border-err": "e67e80",
	"txt-body": "d3c6aa", "txt-muted": "9da9a0", "txt-stats": "859289", "txt-heading-sml": "d3c6aa", "txt-heading-lib": "d3c6aa", "txt-data-lbl": "9da9a0", "txt-data-val": "d3c6aa",
	"acc-base": "a7c080", "txt-accent": "293136", "txt-accent-sc": "3a464c", "txt-accent-hst": "3a464c", "acc-ring-fcs": "a7c080", "acc-ring-heat": "a7c080",
	"ntc-error": "59464c", "ntc-error-edg": "e67e80", "ntc-warning": "55544a", "ntc-warning-edg": "dbbc7f", "ntc-information": "3f5865", "ntc-information-edg": "7fbbb3", "ntc-success": "48584e", "ntc-success-edg": "a7c080",
	"sur-editor-sel": "3f5865", "sur-editor-isl": "434f55", "sur-editor-fmh": "434f55", "sur-editor-fmh-edg": "859289", "sur-editor-cmh": "434f55", "sur-editor-cmh-edg": "e69875",
	"txt-body-emp-bld": "e69875", "txt-body-emp-itl": "e69875", "txt-body-emp-bit": "e69875",
	"sur-editor-note": "3f5865", "sur-editor-note-edg": "7fbbb3", "sur-editor-tip": "48584e", "sur-editor-tip-edg": "a7c080", "sur-editor-imp": "544f5a", "sur-editor-imp-edg": "d699b6",
	"sur-editor-warn": "55544a", "sur-editor-warn-edg": "dbbc7f", "sur-editor-cau": "59464c", "sur-editor-cau-edg": "e67e80",
	"sur-editor-bqu": "333c43", "sur-editor-bqu-edg": "859289", "sur-editor-cde": "3a464c", "txt-link": "83c092", "txt-table-hdr": "d3c6aa",
	"sur-button-std": "555f66", "sur-button-dsb": "4d5960",
	"cdx-main": "d3c6aa", "cdx-icons-rst": "7a8478", "cdx-ring": "a7c080",
};

/**
 * The built-in theme's links (decision 201): each region is linked to the built-in palette colour it is drawn from, by role (Appendix A's colour
 * names), not by matching a hex value. Every region has a palette colour behind it, so none of the built-in theme's rows reads "not from the palette".
 */
export const DEFAULT_LINKS: Readonly<Record<string, string>> = {
	"sur-panel-bg": "bg_dim", "sur-editor-bg": "bg0", "sur-raised-bg": "bg1", "sur-raised-hvr": "bg2",
	"dec-border": "bg3", "dec-drag": "grey0", "dec-border-err": "red",
	"txt-body": "fg", "txt-muted": "grey2", "txt-stats": "grey1", "txt-heading-sml": "fg", "txt-heading-lib": "fg", "txt-data-lbl": "grey2", "txt-data-val": "fg",
	"acc-base": "green", "txt-accent": "bg_dim", "txt-accent-sc": "bg1", "txt-accent-hst": "bg1", "acc-ring-fcs": "green", "acc-ring-heat": "green",
	"ntc-error": "bg_red", "ntc-error-edg": "red", "ntc-warning": "bg_yellow", "ntc-warning-edg": "yellow", "ntc-information": "bg_blue", "ntc-information-edg": "blue", "ntc-success": "bg_green", "ntc-success-edg": "green",
	"sur-editor-sel": "bg_blue", "sur-editor-isl": "bg2", "sur-editor-fmh": "bg2", "sur-editor-fmh-edg": "grey1", "sur-editor-cmh": "bg2", "sur-editor-cmh-edg": "orange",
	"txt-body-emp-bld": "orange", "txt-body-emp-itl": "orange", "txt-body-emp-bit": "orange",
	"sur-editor-note": "bg_blue", "sur-editor-note-edg": "blue", "sur-editor-tip": "bg_green", "sur-editor-tip-edg": "green", "sur-editor-imp": "bg_purple", "sur-editor-imp-edg": "purple",
	"sur-editor-warn": "bg_yellow", "sur-editor-warn-edg": "yellow", "sur-editor-cau": "bg_red", "sur-editor-cau-edg": "red",
	"sur-editor-bqu": "bg0", "sur-editor-bqu-edg": "grey1", "sur-editor-cde": "bg1", "txt-link": "aqua", "txt-table-hdr": "fg",
	"sur-button-std": "bg4", "sur-button-dsb": "bg3",
	"cdx-main": "fg", "cdx-icons-rst": "grey0", "cdx-ring": "green",
};
