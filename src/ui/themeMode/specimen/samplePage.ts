/**
 * The notices tab's sample page (decision 194): the editor shows it in place of the chapter while the tab is open, holding the five alerts as the editor
 * dresses them. Nothing here is a project file; the chapter comes back when the tab is left.
 */
export const SAMPLE_PAGE_BODY = [
	"# A sample page",
	"",
	"These are the five alerts, as they appear in your writing. Below the title band you can also see the banners the editor shows.",
	"",
	"> [!NOTE]",
	"> Useful information that you should know, even when skimming.",
	"",
	"> [!TIP]",
	"> Helpful advice for doing things better or more easily.",
	"",
	"> [!IMPORTANT]",
	"> Key information you need to know to achieve your goal.",
	"",
	"> [!WARNING]",
	"> Urgent information that needs your immediate attention to avoid problems.",
	"",
	"> [!CAUTION]",
	"> Advises about risks or negative outcomes of certain actions.",
	"",
].join("\n");

/** The banners the editor can show above a text (`readOnlyBanner`): the kinds, with their real wording. */
export const SAMPLE_BANNERS: ReadonlyArray<{ kind: "warning" | "information"; reason: string }> = [
	{ kind: "warning", reason: "archived" },
	{ kind: "warning", reason: "created by a newer storyForge" },
	{ kind: "information", reason: "iCloud" },
];
