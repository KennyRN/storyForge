# Depth Check

Kenny, 1 January 2027, from a design written outside this project. Style's last row on the editing side (Kenny, 2 January 2027; it began in the chapter's box). Four linked looks at a finished chapter: which senses appear, where their weight falls, whether the details carry the character's opinion, and which plain nouns arrive bare.

## The rules it keeps

It runs only when asked and never in storytelling. It gives no score and no target, suggests no wording, and changes nothing. Every mark means "worth a look" and can be dismissed. Comparisons are with the chapter's own opening. Nothing leaves the computer. Its words are "neutral", "bare", "description": never "error", "weak" or "missing".

## As built

- **The check** is `shared/checking/depth.ts` (pure), on the lists in `depthLists.ts`; `examineDepth` in `src/core/editingChecks.ts` gives it the chapter without headings, comments and code. It uses the app's own sentences and speech, with no grammar behind it and no new dependency. Harper isn't asked.
- **The lists** are Markdown in the shape a palette has: a heading for each sense, a bullet for each kind. They hold base forms; the other forms are worked out. "(noun)" and "(verb)" are judged by the words either side. A new heading under Senses is a new sense. **They are built in for now:** where an author's own copy would live needs a ruling.
- **The opening** is the first 500 words, and the first 500 after a scene break (a Markdown rule: `***`). The rest is the tail.
- **The map:** sense words in every 100, over a window of 120 words moved 40 at a time. Blue is the share in static sentences.
- **Woven or static:** woven if a pronoun, a Codex person or the point-of-view character is followed by a verb that isn't a still one. A sentence that is all speech is neither. It is a rough guess, for shading the map.
- **A late jump** is three static sense sentences in a row in the tail, or a stretch fuller than any part of its opening. It lists the senses and words the opening doesn't have. **A silence** is 500 words of the tail with no sense word.
- **Opinion** is a marker, or a question mark in the narration, in the same sentence.
- **Plain nouns:** the first mention of each, outside speech. In an opening it is bare, has a picture, or has a picture and an opinion.
- **The panel** (`src/ui/context/depthPanel.ts`): a list marks its finds in the chapter; one thing is marked at a time, so a list puts the open check away and a check the list. Closing Style takes its marks away and keeps what it found. After an edit it says so and waits for Check Again.

## Where it leaves the design

- The second gate was "as full as the opening's middle stretch". In four chapters' worth of *The Great Gatsby* and *Alice*, whose openings are light on sense words, that flagged up to half of a chapter, so it is now "fuller than any part of the opening".
- Verbless sentences are not counted as opinion: that needs grammar it doesn't have.
- The senses have plain names (heat and cold, pain, balance).
- Dismissals last until the app closes: keeping them in the project needs a ruling.
- Left out, as optional in the design: flat verbs, bare nouns in the tail, settings, and a Harper export.
