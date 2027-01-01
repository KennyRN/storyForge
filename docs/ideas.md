# Ideas

Kenny, 1 January 2027: a card on the start screen, called Ideas for now, with "its own internal look, much like the Markdown Editor", where "the open folder only shows the top level folders within ideas folder (one for all the ideas in the app)". Of where that folder is: "the first time it's opened the user can pick. Also they can click on the location to edit the location."

## What it is

- **The card** comes first among the start screen's cards. It opens Ideas. Its last line is where the ideas are kept, and is a button of its own that changes it. With no location yet, either opens the picker. A folder that isn't there says Not found, and its location can still be changed.
- **Changing the location moves nothing** (the coordinator's reading, not ruled on). The picker, the tooltip and the notice afterwards all say so.
- **The screen** is documentForge's: the list, the main editor and the secondary editor, from `shared/workspace/`, in Forge: Temper and the family's rules (blue rows, plain icons, no lines between panels). An idea is an `.md` file, shown without its extension. Open Folder turns the list into the top-level folders and nothing else. It reopens the last folder, and the ideas that were open in it.
- **New Folder** makes a top-level folder. **New Idea** makes an empty `.md` at the top of the open folder. Both refuse a name that is in use, or that Windows can't hold.

## How it is kept safe

- Rust holds the location, in `ideas.json` in the app's data folder. The window is told it for display and can neither set it nor read it as a setting. It opens a top-level folder by name, and only one on the list (`ideas.rs`).
- A whole disk, a project and a folder inside a project are refused as the location, and a project among the top-level folders isn't listed, so a chapter is never edited under these rules.
- What may be written in the open folder is `check_ideas_guard`, and its twin `checkIdeasGuard`, over `test/guard-spec/ideas-guard.json`: documentForge's rules and a new `.md` file, created exclusively. documentForge still can't create a document.
- Saving is the shared writer: compare-then-write, and text that can't be saved safely goes to `_df-recovery/` in the open folder.
- Ideas is the controller's `guest` (`appLife.ts`). It is saved and closed before a project opens, and before the app quits, where it asks again each second until Rust's watchdog.

## Not built

Mixing ideas, spinning them off into a project, and renaming, moving or deleting an idea. Files directly in the ideas folder aren't shown, only its folders; nor is a folder inside the open one until it holds an idea. The typing aids (smart punctuation, autocorrect) are a project's settings, so Ideas has none.

Tests: `test/ui/ideas.ui.ts`, `src-tauri/fs/tests/ideas.rs`, and the guard tables in `documentforge/__tests__/folderGuard.test.ts`.
