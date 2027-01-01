# The editing side (a try-out, on the branch `editing-side`)

A third side, built from storytelling's parts (decisions 179 to 181): the same left panel, the same one chapter editor and the same length bar, with the editing tools in the context panel. **Navigate ▸ Editing** opens it. That is a temporary way in: where it belongs (its own tab in the library, decision 180) is still to be wired.

## As built

- **The sides are one table**, `src/ui/sides.ts`: for each side, its name, its left panel, whether its workspace is the chapter, and whether it has the tools. `model.showSide(side)` moves to one; Flip Side still goes between the library and storytelling, and from editing goes to the library. A project never opens in editing.
- **The context panel** (`src/ui/context/editingTools.ts`) holds the tools, on a card, and the scores beneath them, and nothing else.
- **A Codex entry opens under the Codex list** (Kenny, 1 January 2027; `src/ui/faces/codexEntryPanel.ts`), on this side only: the list has three tenths of the space and the entry seven. Its row goes to the top of the list, or as near as the list's end allows; the order doesn't change. Another entry takes its place, and the same one again closes it and puts the list back where it was scrolled to. It is storytelling's own entry element, moved, so the open note and its undo go with it between the sides.
- **The checks Kenny asked for** (1 January 2027): spelling, grammar, tenses, homophones and passive sentences, at the top of the list. All but homophones come from the checking helper, which holds Harper: `docs/checker.md`.
- **The first tools** (`src/core/editingChecks.ts`, pure): repeated words (within 40 words, leaving out common words and Codex names), doubled words, filler words, filter words, adverbs, and long sentences (40 words or more). **They are a first guess, not a ruling:** each is one entry in a table and one list of finds. Opening a tool lists its finds and underlines them in the chapter (`src/ui/editor/editMarks.ts`); choosing a find selects it there.
- **The tools only read.** They follow the chapter through `EditorHost.watchText`; nothing they do changes the text, the undo history or a file (an architecture test, and a byte-for-byte interface test).
- **The chapter's scores** (Kenny, 1 January 2027; `src/ui/context/chapterScores.ts`): a box of its own at the foot of the panel, always there and always the same height. **Reading Ease** is Flesch's score (`shared/checking/readingEase.ts`, syllables counted by rule) with a word for it, and the rough reading age under the pointer; it needs 100 words. **Sentences** is a heat map (Kenny, 1 January 2027, to try in place of the strip of lines): a square for each sentence in reading order, in the word count history's four greens, brighter the longer it is (1 to 7 words, 8 to 15, 16 to 25, 26 or more). The pointer reads a length; the squares are not clickable, and shrink to fit a long chapter. **Paragraphs** gives the average and the longest, and a click goes to the longest.
- **Fourteen checks, five tools** (Kenny, 1 January 2027): Spelling, Grammar, Tenses, Homophones and **Style**. Doubled words are listed under Grammar, as they are nearly always a mistake, and still are when the helper can't be started. Style holds the matters of taste, each a row with its own count, one open at a time: passive sentences, repeated words, filler words, filter words, adverbs, sentence openings (three or more narrated sentences in a row that begin alike), wordy phrases and clichés (`shared/checking/phrases.ts`, our own lists), and long sentences. Its count is the sum of theirs.
- **The webview's own red underlines are off on this side** (Kenny, 1 January 2027, replacing decision 180 here), in the chapter and in the Codex entry beside it: only the Spelling tool marks spelling.
- **Each tool has its own colour** (Kenny, 1 January 2027), on its title, its highlighted row, and its finds in the panel and the chapter: spelling bronze (`flash-a01`), grammar violet (`flash-c01`), tenses grey-green (`flash-b01`), homophones purple (`flash-d01`), and `blue-an00` for the rest. The purposes are `--purpose-edit-*`.
- **Changing between storytelling and editing ends the writing session** (decision 180, point 5), by way of the library too.
- Editing shares storytelling's panel widths, so no panel moves between the two and no new setting is stored.

## Not built

- **The session's "made in editing" flag** (decision 179, point 6). It adds a key to the session files, whose form isn't ruled. Until then a session on this side is an ordinary one, and its words count in the storytelling figures.
- **Making a correction by clicking it.** The tools show corrections; the author types them.
- **The list of words the author often misspells**, name consistency and the author's own replacement rules (Kenny, 1 January 2027: next).
- **The chapter flags and the app's own right-click menu** (decisions 179 and 180).
- **Kenny's own icon.** The menu's is a stand-in, Tabler's pencil.
