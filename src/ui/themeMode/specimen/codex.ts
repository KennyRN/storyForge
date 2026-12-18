/**
 * The theme mode's sample Codex (Brief 25 §2.3): people and places named in chapter XXIX, written fresh for the specimen. Between them the notes
 * carry every element the editor dresses: bold, italic, bold italic, a link, a block quote, inline code, a table and the five GFM alerts.
 * Types are the registry's own (person, place, populace), so the type icons show.
 */
export interface SpecimenNote {
	/** The file's name without `.md`, which is the entry's name. */
	name: string;
	type: "person" | "place" | "populace";
	body: string;
}

export const SPECIMEN_NOTES: readonly SpecimenNote[] = [
	{
		name: "Hereward",
		type: "person",
		body: `The knight Sir Dade could not praise enough: *“His better saw I never.”* He is the one **above them all** in [Ely](Ely.md), and the one the Duke wants at his own side.

> “When shall I have that fellow at my side?”

> [!NOTE]
> Named by Dade as the man who beat down the swords. The Duke thought as much.
`,
	},
	{
		name: "Sir Dade",
		type: "person",
		body: `William’s old friend, fat and well-liking after a month in [Ely](Ely.md). He went in on foot and came out on a **fast hackney**.

| Went in | Came out | Ransom |
| --- | --- | --- |
| On foot, a prisoner | On a hackney, in new clothes | None |

> [!TIP]
> He swore on the holy Gospels to tell the whole truth, and he keeps his oath.
`,
	},
	{
		name: "William",
		type: "person",
		body: `The Duke, later the King. He loved Dade, thinks of the Isle of Ely more than of *the celibacy of the clergy*, and means to ***keep Lent in Ely before he dies.***

> [!IMPORTANT]
> “I will make an abbot of every one of them.”
`,
	},
	{
		name: "Earl Warrenne",
		type: "person",
		body: `He had not yet forgotten his brother’s death, and called Dade a fool for praising an outlawed villain.

> [!WARNING]
> Short with Dade in the Duke’s tent: the King let Dade speak anyway.

> [!CAUTION]
> Do not take his word over Dade’s: the Duke has not found Dade drunk or lying.
`,
	},
	{
		name: "Ely",
		type: "place",
		body: `An island in the fens: wild-fowl, herons, pike and perch, and a deer-park with a thousand head. The monks threw it open to the rebels.

Kept as \`ely-isle\` in the plans: [Hereward](Hereward.md) is there, with the earls Edwin and Morcar.
`,
	},
	{
		name: "Cambridge",
		type: "place",
		body: `The Duke’s camp, where Dade rode in *a month after the fight*, boisterously received **as one alive from the dead.**
`,
	},
	{
		name: "The monks of Ely",
		type: "populace",
		body: `Kin to a thane, a knight or even an earl, **brother by brother, cousin by cousin**, like a pack of wolves. They believe the old-wives’ fable of Bruman and the sack.
`,
	},
];
