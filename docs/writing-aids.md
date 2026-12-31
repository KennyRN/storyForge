# Writing aids: typewriter scrolling (Brief 23, as built)

The cycling guide, the brief's second half, is not built. Kenny asked for typewriter scrolling on its own, built without the H1 stop.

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
