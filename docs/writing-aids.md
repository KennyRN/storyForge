# Writing aids: typewriter scrolling and the cycling guide (Brief 23, as built)

Typewriter scrolling was built first, without the H1 stop. The cycling guide (last section) followed on 1 January 2027.

## What moves the text

CodeMirror calls its `scrollHandler` whenever a transaction asks for a position to be brought into view. That is typing, deleting, Return, pasting, the typing aids, undo and redo, the caret keys, find and replace, an inserted Codex link and the special-characters palette. It is never a click, a drag, a drop, a reload from disk or a change of layout. So the handler is the whole rule, and there is no list of events to keep up to date. Page Down asks for its own place on the screen; the hold replaces it.

## The height, the start and the end

- The middle of the caret's line sits at half, or a third, of the scrolling box (the find panel, when open, is outside it).
- The position is limited to the box's own range, so nothing moves until the caret reaches the set height, and nothing is added above the first line.
- The space under the text is the larger of the ordinary 30vh and what the last line needs to rise to the set height (`--typewriter-room`, measured when the layout changes). It counts towards the box's full height, so a short chapter has nowhere to scroll.
- Opening a chapter is unchanged. The hold starts with the first keystroke.

## Motion

120 ms, eased out; a jump with reduced motion. Each keystroke replaces the glide in progress. If the caret's line would be off screen, the box first goes to the nearest place that shows it and glides from there. A wheel, a touch or a press ends a glide where it is.

## Differences from the brief

- **The settings are in Settings ▸ Writing ▸ typing behaviours,** not Appearance: since 1.14.0 Appearance holds only the data colours.
- **The menu's tick** travels with `set_menu_state` as a second argument, `checked`. No new command.

## Checked

`test/ui/typewriter.ui.ts` and `src/ui/__tests__/typewriter.test.ts`, in Chromium. **Still to do on the Mac:** the same file in WebKit, the full `npm run test:ui`, `npm run test:typing` with the aid on, `npm run test:settings-sync`, and the menu's tick in the built app.

# The cycling guide

Kenny, 1 January 2027: back, "but instead of a flag I just want it to be a line guide". So it is Brief 23 §2 without the flag.

- **Where the lines fall** (`src/core/cyclingGuide.ts`): under each paragraph (a line of the file) where the chapter's running word count passes another multiple of the cycle length. A paragraph that passes several has one line.
- **The count is the chapter's own.** The plugin counted line by line and so counted words inside a comment that ran over several lines. This takes comments out first, as `countWords` does; a test compares the two on every fixture.
- **How it is drawn** (`src/ui/editor/cyclingGuide.ts`): a CodeMirror layer over the text. It takes no height, never takes a click, and is hidden from the screen reader. It sits under a table drawn as its grid too.
- **Where:** the chapter editor only, never a Codex note, and not while the chapter is open for editing (decision 181).
- **Settings:** "cycling guide" (off by default) and "cycle length" (300, 500 or 750 words; 500 by default), in Settings ▸ Writing ▸ typing behaviours, stored as `cycling-guide` and `cycle-length`. An unknown value draws the default and is never rewritten.
- **No colour setting,** unlike the brief: Forge: Temper is the only theme, and the data colour's choices have gone. The line is the data colour (`--purpose-cycling-guide`, `flash-b01`).
- **Thickness:** 1 px (`--guide-thickness` in `faces.css`), Claude's choice until Kenny picks from 1, 2 and 3.
- **Speed:** the whole chapter is counted again at each change: about 3 ms for 20,000 words, measured in Node on Linux, so there is no need to count only from the changed line.

**Checked:** `test/ui/cyclingGuide.ui.ts` in Chromium, and the unit tests. **Not yet:** WebKit, and the built app on a Mac or Windows.
