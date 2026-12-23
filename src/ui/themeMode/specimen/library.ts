/**
 * What the library side of the theme mode shows beside *Hereward the Wake* (Brief 27 §3): the series, two more novels, synopses, a plot note and an archived
 * entry. **The two other novels, and every word here, are invented for the sample;** none of it is Kingsley's, and the series description says so on screen.
 */
export const SPECIMEN_DESCRIPTION = "Three novels of the fens after the Conquest. *Hereward the Wake* is Charles Kingsley’s; the other two are invented for this sample, and nobody has written them.";

export const SPECIMEN_SYNOPSIS = "An outlaw comes home to find a Norman lord at his mother’s table, and takes the fens against a king.\n\n**The isle of Ely** holds out behind its water and its reeds, while the monks count what the siege is costing them.";
export const SPECIMEN_PLOT = "Dade rides in, *fat and well-liking*, when he was given up for dead. His ransom tells the Duke more about Ely than his spies have.";

export interface SampleNovel {
	title: string;
	synopsis: string;
	/** Each chapter's title and length in words. */
	chapters: ReadonlyArray<readonly [title: string, words: number]>;
	/** Its cover: none, or one that is recorded and can't be shown. */
	cover: "empty" | "missing";
}
export const SAMPLE_NOVELS: readonly SampleNovel[] = [
	{
		title: "The Reed Cutters of Crowland",
		synopsis: "Ten years on, a reed cutter’s daughter finds a sword in the mere and a name on it that nobody will say aloud.",
		chapters: [["What the water gave back", 2310], ["The abbot’s boat", 1740], ["Ice on the Welland", 2980]],
		cover: "empty",
	},
	{
		title: "A Lantern at Aldreth",
		synopsis: "The causeway is gone, and someone still lights the lantern at the end of it.",
		chapters: [["The ferryman’s wage", 1960], ["Lights on the levels", 820]],
		cover: "missing",
	},
];

export const ARCHIVED_NOTE = { name: "The ferryman", type: "person", body: "Dropped from the second draft: *the lantern* does his work now.\n" } as const;
