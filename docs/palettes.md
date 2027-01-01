> **Not in the app now (1 January 2027).** Palettes and saved themes went with the theme mode; the code was last whole at commit `9de9e52`. Files already in `_backstage/storyforge/palettes/` and `themes/` are neither read nor changed.

# Palettes and saved themes (Brief 26, H1)

Branch `theme-mode`, surveyed at app version 1.13.0, after the commit "the tabs are the library side's own icons; the panel widths tab is two Settings sliders" (decision 195). **Nothing in the app has changed for this document.** Mock-ups (2x, drawn as static HTML, rough like Brief 25's; Chromium) are in `docs/palettes-mockups/` (`mockup.html` and six PNGs). H1 stops here for rulings.

## 1. What the survey found

- **The backstage layout.** `BACKSTAGE_ROOT` is `_backstage/storyforge`. It already holds `project.md`, `codex.md`, `notes.md`, the `sessions/` folder (written by `core/sessionFiles.ts`) and one folder per novel code. `projectIndex.ts` scans it eagerly (`EAGER_ROOTS`), and reconciliation only acts on the per-novel folders, so a `palettes/` and a `themes/` folder beside `sessions/` is the same kind of thing. H2 proves that reconciliation, backups and the temp tidy leave the two folders alone.
- **The guard needs no new rows.** Every path under `_backstage/storyforge/` is already allowed for write, create and (for `retire`) removal; `recovery-create` already allows `_sf-backup/recovery/<any folder>/<name>.md` (`guard.ts`, `test/guard-spec/guard.json`). The Rust guard passes the same table. So palettes and themes need **no guard change and no new Rust command**. This is the §6 stop condition checked: it doesn't trigger.
- **The safe writers.** The `Backend` has compare-then-write (`writeTextIfUnchanged`), exclusive create (`createFile`), exclusive `rename` and `retire` (into `.trash/`, never deleted). Window code reaches them only through the Project handle, as the session files do. Opening a project writes nothing; the new files are written only by Save, the maker and Delete.
- **Settings.** `project.md` is read and written through `settings.ts` (`setSetting`, checked inside `modifyFrontmatter`'s transaction, decision 96). An outside change is re-read in place (`rereadSettings`); palette and theme files will use the same route (§7).
- **How colour and type reach the app today.** Colours are `--purpose-*` custom properties, set by CSS from `data-…-colour` attributes (the settings' swatches). The theme mode's sandbox sets literal `--purpose-*` values inline on `documentElement`, which beat those rules (checked in decision 185). Type is `applyAppearance(settings)`, which writes `--ts-<style>-*` from the `appearance-*` keys.
- **The regions.** `themeMode/regions.ts` holds Kenny's names, each setting one or several purposes. Copy theme already writes `### <region>` then its hex, then `## Type` with each style's font, weight and size (`docs/theme-mode-h2/copy-theme-default.md` is the default's text).

## 2. Folders, file names, the key and the version

- **Folders:** `_backstage/storyforge/palettes/` and `_backstage/storyforge/themes/`, created when the first file is written (never at open).
- **File names.** The file's H1 is the true name; the file name is made from it **once**, when the file is created or renamed: keep letters, digits, spaces and `-_()`; replace `/ \ : * ? " < > |` and control characters with `-`; trim; drop a trailing dot or space; refuse the Windows reserved names (the rules and the helper are `core/windowsNames.ts`, as for new chapters and notes). A name that would clash with another file, **ignoring case and accents**, is refused with the reason (no automatic "2"). Rename changes the H1 and the file name together (exclusive rename, then the compare-then-write of the text). Names shown and sorted are the H1s, in natural order.
- **The key.** One key in `project.md`: **`theme`**, whose value is the chosen theme's path inside the backstage folder, for example `theme: themes/nord.md`. The built-in theme is the absence of the key (so a project without one is untouched). **Finding the file:** by the path first; if there is no such file, by the H1 (the 5 November sketch), comparing names ignoring case; if neither is found, the app draws Everforest Soft Dark and says so once. **Choosing Everforest Soft Dark** (the built-in) removes the key through the same minimal edit. *(Ruling needed: remove the key, or write `theme: builtin`.)*
- **Format version.** Palettes carry none: Kenny's format is H1 and table, read by other apps, and a version line would be noise there (columns are found by heading, which is its own tolerance). **Themes carry `theme-format: 1` in frontmatter**, as `sessions-format: 1` does, so a later change can refuse a newer file instead of misreading it. `project.md`'s own `format-version` stays 1: **a new optional key is not a format change** (decision 14 asks the first *format* change to add one; the key is unknown to older apps and survives their rewrites, as every unknown key does), and the two new folders are ignored by older versions. *(Ruling needed.)*

## 3. The theme file

A theme is Copy theme's Markdown, with frontmatter and a palette section added; **the file and Copy theme's text are the same text.**

```markdown
---
theme-format: 1
palette: nord
---

# nord

## Colours

### sur-panel-bg
2e3440 (nord0)

### sur-editor-bg
3b4252 (nord1)

### sur-raised-bg
d8dee9
…
## Type

### Interface font
Atkinson Hyperlegible Next
### Body
Atkinson Hyperlegible Next, 400, 13 px
…
```

- **The palette is named in the frontmatter (`palette: nord`)**, the one place a reader looks, and the one place a rename must change (an app with no palettes ignores it). Linked colours are `hex (name)`; unlinked are the hex alone; the notices tab's regions follow the colours', as Copy does today. Panel widths are never in the file.
- **A theme takes its palette's name** (Kenny): the theme for the `nord` palette is "nord", so a project holds one theme per palette. Everforest Soft Dark (built in) is a read-only theme with its own built-in palette; saving a change to it creates **Everforest Soft Dark (modified)**, linked to the built-in palette. *(Open: if the author then saves a theme from the `nord` palette that has been modified, it is "nord", overwriting the earlier "nord" file by compare-then-write, never merging.)*
- **Reading is forgiving, writing is exact.** Unknown sections and lines are ignored when reading; a region missing from the file starts at Everforest's value; a bad hex means that region uses Everforest's value and the theme's row is flagged. Nothing in a theme file is ever rewritten because it was read.

## 4. How a chosen theme reaches the whole app

- **One function, `applyTheme(theme)`,** sets the same inline `--purpose-*` literals the theme mode's sandbox sets (the regions' purposes), on `documentElement`, and the theme's type into the in-memory settings the type layer already reads. It runs at open (after the project's settings are read), when the chosen theme changes (Save, selector, an outside edit) and when a linked palette colour changes. **No CSS rule is changed:** inline values beat the `data-…-colour` rules, as the theme mode proved.
- **The theme mode itself** keeps working as a sandbox over the same function: the specimen sees the unsaved theme; the app behind it keeps the saved one until Save.
- **Type is applied in memory.** The theme's type overlays the `appearance-*` values the app reads, **without writing them to `project.md`**. Once a theme is chosen the old keys aren't read (§5).
- **A project without a theme** is exactly as today: it draws Everforest Soft Dark with the existing type and colour keys, and **nothing is written** at open.
- **The first time the theme mode opens in such a project,** if the old keys differ from the defaults, it starts as an unsaved **Everforest Soft Dark (modified)** holding them (the colour swatch keys map to their regions: selection, bold, italic, bold italic, small heading, library header, data label, data value and the Codex colour; the type keys to their styles). Nothing is written until Save. **The old keys are never rewritten or deleted.**
- **Cost.** Setting about 60 custom properties on one element is cheap, and it already happens in the theme mode on every change. The app's first paint at open uses the saved theme once, before the window shows (no flash of the default).

## 5. Settings ▸ Appearance: what is left

Appearance today has four sub-pages (interface, library mode, storytelling mode, writing). Everything in them moves to the theme mode **except these controls, which the regions don't cover ("left as now, not named")**:

- the **data colour** (`data-colour`), the **chapter length bar colour** (`chapter-bar-colour`), the **rail colour** (`rail-colour`),
- the **placed** and **unplaced** chapter list colours.

**Proposal:** Appearance stays as an entry with one page, "data and overviews", holding those five swatches, so nothing becomes unreachable, with a line pointing to the theme mode for colours and type. The sub-page row goes. The swatch rules (a swatch that can't be chosen, decision 159) stay. *(Ruling needed: this, or move these five into the theme mode as a "data and overviews" group of the colours tab.)* A stored value in any removed key is left on disk and never rewritten.

## 6. The palette maker, the picker and the files

- **The maker** is one component, `screens/paletteMaker.ts`, mounted in the theme mode (in place of the controls card, with a "Back to the theme" button, so the specimen stays) and as a Settings page (a new entry **Palettes**, with its own icon from Settings' set, for you to confirm; none of the five fits, so I'd propose the dashboard icon's neighbour, "colour swatch", from the app's own set, or you supply one). Mock-ups 1 and 2.
- **Rows** are hex, name and description with a square-rounded chip, in natural order; add and delete only; a bad hex shows the red border, a repeated name is flagged, **Save is off while any row is bad and the maker says which**.
- **Saving** is one compare-then-write of the whole file. The file is written in one fixed form: `# <name>`, a blank line, the three-column table with the header row, rows `hex | name | description`, **lower case, no `#`**, natural order. Whatever else the file held (other columns, other tables, prose) **is lost on the first save through the app**. *(Ruling needed: accept this, or refuse to save a file that has anything the maker doesn't know, and say so.)*
- **Bad rows when reading** are skipped and listed in one notice ("2 rows in nord were skipped: …"); the app never rewrites the file because of them.
- **Delete** asks first, and says if a theme uses the palette. **The route:** a copy to `_sf-backup/recovery/_palettes/<name> <stamp>.md` (create-only, read back, as recovery files are), then `retire` into `.trash/`. *(You said "the app's backup folder": the recovery copy is that; the `.trash/` step is what the app's only removal route does, and keeps the file's name. Ruling needed: both, as proposed, or the recovery copy and the removal only.)* A theme that used the palette keeps its stored hexes (§7).
- **The built-in palette** is in the app (read-only, from `Theme Licences.md`'s Everforest values); Duplicate is its only route to editing.
- **The picker** (mock-up 3) opens on a region's chip: chip, name and hex in natural order, the description as a tooltip, the current link marked. Choosing links; typing in the hex box unlinks. It is a floating surface (the one shared shadow, selected row as in the Codex list).

## 7. Linked colours and the live files

- **Stored form** `2e3440 (nord0)`. While the palette has `nord0`, the palette decides; the stored hex is used if the name is gone (the row flags it, mock-up 6; a notice says so once on opening the theme mode).
- **Changing `nord0` in the maker changes every region linked to it** at once, in the specimen, and in the app once saved. **Renaming a colour** in the maker keeps links (it rewrites the saved theme's names on the next Save, and the maker says so); **deleting** one leaves the links to fall back to their stored hexes.
- **Outside changes.** A palette or theme file changed outside is re-read and applied live, as `project.md` is (Fix 6): `changed`, `appeared` and `vanished` in the watcher batch for the two folders. Reading never writes. An open maker follows, except a field being typed in; a theme file deleted outside keeps the last values for the session and says so once.
- **The theme mode and the files:** the theme mode never reads a half-typed palette; the maker's unsaved rows do reach the specimen as they change, as the brief asks, but not the rest of the app.

## 8. The selector and the buttons

- **Selector:** built-in themes, then the project's, in natural order (mock-up 4). **Unsaved changes + another choice, or Close** ask Save, Discard or Keep editing (mock-up 5; Fix 8's dialog).
- **Top row:** selector, **Save**, **Copy**, **Close**. **Reset** and **Apply** go; Apply's widths now ride with Save (the tooltip says: "Save this theme to the project, and these panel widths to this computer.").
- **Save** writes the theme file, sets the `theme` key, and writes the panel widths (decision 194's route). Saving over "Everforest Soft Dark" is refused and offers "(modified)".
- **Read-only projects.** In a read-only or frozen project Save is off with the reason (the same as Apply today); the theme mode still works as a sandbox and Copy still works. A project a newer storyForge made opens read-only: no theme files are written.

## 9. Windows

The paths go through the core's `/` form; file names follow `core/windowsNames.ts`; the two new folders are ordinary files for the Windows disk rules (exclusive moves, retry on sharing). The maker and picker are plain DOM, so the Chromium runs cover them. H2 includes Chromium pictures from the Windows runner.

## 10. Tests that will exist (from §8 of the brief, with what I would add)

Unit: reading a palette (any heading order and case, with and without `#`, no description, bad rows listed, natural order), links (palette decides, stored hex when the name's gone), a theme written and read back, Copy equal to the file, a built-in never overwritten, "(modified)", the starting state from old keys. `test/ui` in WebKit and Chromium: opening writes nothing (byte for byte, with and without a theme); maker new, edit, rename, duplicate, delete, bad row blocks save; a linked region follows a palette change; save, discard, keep editing; the theme colouring both sides; outside changes applied live. Added: a `guard` test that no new guard row is needed (the table is unchanged), a Windows-name test for the two new file kinds, and a test that an unreadable theme or palette file is never rewritten.

## 11. Questions for your rulings

1. **The `theme` key and the built-in:** remove the key when Everforest Soft Dark is chosen, or write `theme: builtin`? (§2)
2. **Versions:** palettes none, themes `theme-format: 1` in frontmatter, `project.md`'s `format-version` unchanged. (§2)
3. **Is the palette named in the theme's frontmatter**, with Copy equal to the file (so Copy includes the frontmatter)? (§3)
4. **A palette file with more than the maker knows:** overwrite on first save, or refuse to save it? (§6)
5. **Delete:** recovery copy and `.trash/`, or the recovery copy alone? (§6)
6. **What stays in Appearance** (§5), and **the Settings entry's icon** (§6).
7. **Unsaved palette edits in the maker:** shown on the specimen as typed (the brief), but is closing the maker with unsaved rows a Save, Discard or Keep editing dialog too? I assume yes.

## Rulings (decision 198) and as built

Built on `theme-mode`, version 1.13.0 (no bump). No Rust change and no new guard rows: everything goes through the existing safe writers (`createFile`, `rename`, `updateText`, `retire`) under `_backstage/storyforge/`.

- **Files:** `core/palette.ts` (read, write, problems, linked colours, the built-in palette), `app/themeLibrary.ts` (load, create, save, rename, delete for palettes and themes; compare-then-write; a delete keeps a recovery copy under `_sf-backup/recovery/_palettes/` or `_themes/` and retires the file to `.trash/`).
- **Themes:** `theme-format: 1` and `palette: <name>` in the frontmatter; Copy gives the file's whole text. Palettes carry no version line. A palette holding more than the maker understands (extra columns, text outside the table) opens read-only with Duplicate; it is never overwritten.
- **Choosing:** Save on the built-in theme writes only `theme: Everforest Soft Dark`; a project with no `theme` key draws as before and nothing is written at open. A theme file is named by its path. The chosen theme colours and types the whole app (`ui/themeRuntime.ts`).
- **The theme mode's top row** is the theme selector, Save, Copy and Close (Reset and Apply are gone; panel widths are saved to this computer by Save). Closing or choosing another theme with unsaved changes asks Save, Discard or Keep editing.
- **The palette maker** (the palette tool button in the theme mode's bottom row, and Settings ▸ Palettes): selector, Save, Close; New, Rename, Duplicate, Delete beneath; each row is chip, hex, name, then its description on a full-width line. No heading, no foot buttons. Unsaved rows ask Save, Discard or Keep editing. A bad hex is red and blocks Save. The palette tool button is Tabler's filled `palette` (Brief 31).
- **Settings ▸ Appearance** kept one page, "data and overviews", until decision 205 (Brief 27) took the page away; see the section at the end. Retired Appearance controls and their tests were removed or converted (the Codex-colour, type-style and similar tests now seed the key through `seedProjectMd`).
- **Not done:** decision 197's text-styles changes (the "default fonts" and "font choices" headings, moving notices-only styles): its text never reached me.
- **Known, pre-existing:** creating `project.md` also writes `format-version`, `auto-focus` and `layout`. `tweaks3.ui.ts` "no padding before the first recorded week" fails on the current date (a history of more than five weeks), with or without this work.

## Decision 199: the retired Settings tests, and what covers them now

Every test below was removed or converted when Settings ▸ Appearance shrank to "data and overviews". Theme-mode tests are in `test/ui/themeMode.ui.ts`.

| Retired or converted test | Now covered by |
|---|---|
| Codex colour on the Appearance page and works from there | converted in `codexlook.ui.ts` (the key is seeded; the app still reads it) · theme mode: "the Codex list's colour is a region" |
| Five data swatches, blue chosen, opening writes nothing | kept on the "data and overviews" page (`swatches.ui.ts`, `settingsSync.ui.ts`) |
| Four navigator parts each with font, weight and size; opening writes nothing | "a font, a size and a colour change the specimen"; "entering … leaves the project byte for byte as it was" |
| A font changes only its own part and is written to `project.md` | "Save writes the theme file … never the old colour or type keys" (the type goes into the theme file, not `project.md`) |
| Weights: Courier Prime regular and bold, nearest weight kept | "weights are the family's own" |
| Fraunces has no Softness or Wonk control | no longer applies: the theme mode has no Softness control at all; the stored key is still never read or rewritten (unit tests) |
| Size is a slider: drag previews, release saves once, arrows step | "a size is a slider over its style's range"; the save-on-release rule no longer applies (nothing is stored until Save) |
| A sample line per part follows its font and size | no longer applies: the specimen itself is the sample |
| An unknown font or size in `project.md` is the default and isn't rewritten | "an unknown font or size in project.md … is never rewritten" |
| Text colours: each choice applies in every surface; five rows with a sample | "a font, a size and a colour change the specimen"; the colour rows in "each colour row shows its descriptive name"; the selection rule is the app's own CSS (`colours.ui.ts` keeps the surfaces test) |
| Appearance's four sub-pages, arrow keys between them, grid, previews, sticky row | no longer applies: one sub-page remains, and the theme mode's four tabs have their own keyboard test |
| Small heading has a colour | "each colour row shows its descriptive name" (`txt-heading-sml`) |
| Interface font changes followers, Writing font leaves the interface alone | "a base font changes only the styles that follow it" |
| Library mode's styles, library header and list colours reach the left pane | no longer applies until the theme mode covers the library side (decision 198 item 6) |
| Body bold sits under Body, labels lowercase | "each colour row shows its descriptive name" and the tabs test (lowercase labels) |

Also in this round: a theme-mode test that choosing a palette colour through a region's picker links it, that editing the palette changes the region and typing a hex unlinks it; one that an outside edit to a palette file applies live; one for the two text-styles headings.

**Bugs found by those tests and fixed:** the colour chip was a button hidden from the screen reader (`aria-hidden`), and an outside edit to a palette file reloaded the library but never reached the open theme mode.

**Text styles tab (decision 199 item 1):** "default fonts" above the interface and writing fonts, "font choices" above the styles, both in the colours tab's heading look. No style is used only by warnings, notices, alerts or their banners (no notice or banner rule names a type style), so nothing moved to the notices tab.

**Timing cases for the next sweep:** with three workers, `menus`, `codexlook`, `settings19`, `modal` and some `settingsSync` and `tweaks3` tests time out at 7 to 15 s under load and pass alone. The gate for now is each file passing with one worker. `tweaks3.ui.ts` "no padding before the first recorded week" depended on today's date: it failed on main too, and now uses a fixed clock.

## Decision 205 (Brief 27): Settings ▸ Appearance is gone, and what covers its last tests

The theme mode now has the library side, so the last page of Appearance went. Its keys in `project.md` are still read and never rewritten; a saved theme that doesn't name one of the later rows leaves that row as the keys draw it.

| Retired or converted test | Now covered by |
|---|---|
| A read-only project's colour swatches are crossed out (decision 159) | no longer applies: Settings has no colour swatches. The text chips' disabled look is kept in `swatches.ui.ts` |
| The chapter length bar has seven swatches; choosing one writes the key | the key's drawing is kept in `gfm.ui.ts`; choosing is the theme mode's "chapter length" row |
| A change replaced elsewhere is reported (it used the bar colour) | converted in `settingsSync.ui.ts` to Series numbering |
| Library colours reach the left pane | `themeLibrary.ui.ts`: "the bars, the lists and the empty cover follow their rows on the specimen, and in the app after Save" |
| (new) updating changes nothing | `themeLibrary.ui.ts`: a project's own colours with no theme, a 1.14.0 theme, and the built-in under its old name |
