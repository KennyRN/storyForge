> **Not in the app now (1 January 2027).** Kenny rolled the theme mode back to one page, Fonts (`src/ui/fontsPage/`, opened from Settings). This document describes what was built before that; the code was last whole at commit `9de9e52`. Themes are on the roadmap to be built again.

# Theme mode (Brief 25): H1 survey, partial (second pass)

Branch `theme-mode`, from `main` at `92d3103` (v1.13.0). Nothing in the app has changed. **This is a partial H1:** the code survey is done. The mock-ups, the passages and the two engine checks are not (see "Not yet done").

## 1. The components: they can't take sample content as they are

`mountNavigator`, `mountStats` and `mountCodexTree` all take the real `AppModel` and read `model.running`:

| Component | What it reads | Routes it can reach |
|---|---|---|
| Navigator (`faces/navigator.ts`) | `model.running`, `model.nav` | `openChapter`, `addNextChapter`, `openLibraryTab`, `switchNovel` |
| Codex list (`faces/codexTree.ts`) | `model.running.opened.project` (`getCodexView`, filter state), `model.editors`, `model.nav` | create, rename, drag, archive, `toggleLore`, `select`, `touch` |
| Stats (`faces/stats.ts`) | `model.running.sessions.live()`, `model.nav.statsCount` | `openHistoryDialog`, `setStatsCount` |

**Proposal:** a **sandbox model**, a second `AppModel` (a subclass, or the same class built over a stand-in controller) whose `running` is a real `Project` over an in-memory backend holding the sample Codex. `test/helpers/memoryBackend.ts` and `memoryProject.ts` already do this for tests, but they live under `test/`. They would need to move into `src/` (a small, mechanical change).

- **For:** the real components draw real data and can't drift.
- **Against:** the Codex list's write routes (create, rename, drag, archive) would then work on the in-memory project. §2.3 wants them inert. Two ways:
  - **(a)** hand the sandbox project a backend that **refuses every write**. Then nothing can change, and no write can reach the disk because there is no disk. Lowest risk and my recommendation.
  - **(b)** add a `sample` option to the components that disables the routes. This touches the storytelling side's components, which is a stop point in §5.
- **Stats** needs `running.sessions` absent (so `live()` is null) and fixed figures. Needs a small seam: either the sandbox model returns fixed counts, or `mountStats` takes an optional `figures` argument. **I can't yet say which is smaller without reading `stats.ts` lines 60–130 properly.** If it needs a component change, that's a stop point and I'll ask.
- **The navigator** calls `model.running` for the novel and chapter lists. With the in-memory project holding one series, one novel and a few placed chapters, it should work unchanged. The chapter selector's "choosing one changes nothing" then needs the sandbox's `openChapter` to be a no-op.

**Nothing found that stops the work,** but the stats seam is unverified.

## 2. The editor in memory

`mountSessionEditor(parent, session: ProseSession, …)` needs a `ProseSession`, which is the write route. `mountReadOnlyEditor(parent, body)` has none but is read-only. So the specimen needs a **third mount**: the same `common` extensions, the typing aids, links and find, with no `ProseSession`. That is a small factored-out function in `editor.ts`, not a new editor.

- It never imports `proseWriter` or the session tracker. An architecture test can assert that, as `chapterText.ts` has one.
- **If the typing aids or links need `session`, stop.** Not yet checked: `typingAids` is passed `typing()` options only, so probably not.

## 3. Entering, leaving and sessions: the brief's premise is wrong

**§1 says "entering ends the writing session in the same way flipping sides does today." It doesn't.**

- `model.flipFace()` (`ui/model.ts:322`) changes `nav.face` and touches `face`. It never calls `SessionRecorder.end()`.
- A session ends only on idle (`checkIdle`), on close, or at the next open after a crash.
- Decision 180, point 5 (changing between storytelling and editing ends the session) is a future decision and isn't built.

**Proposal for the theme mode:** do nothing to the session on entering. The theme mode never feeds the recorder (§2.5), so the open session simply idles as it would if the author stopped typing, and may end by its own idle limit. This keeps "no new writes". **Alternatively** end the session on entering, which would be a write (the session file). **Kenny to rule.** I recommend doing nothing.

**The hidden work:** the chapter editor and the open note stay mounted, and `inert` while covered, as the library side does today (`centreCovered`). I'd add the theme mode as a third `face` value or a flag beside it. Nothing typed is lost because nothing is unmounted.

**A new menu item** needs a Rust change: `View ▸ Theme Mode` in `src-tauri/src/lib.rs` beside `flip-face`. The brief allows "no new Rust command beyond the menu item". It is a menu item, not a command, so I read this as allowed. **Confirm.**

## 4. The styles the specimen draws (§3.2)

From `core/typeStyles.ts`. The specimen draws these, so they get controls:

| Group | Styles | Where it shows |
|---|---|---|
| Base fonts | Interface, Writing | everything |
| Interface | body, body bold, small heading, hint | controls card, Codex card, stats |
| Navigator | series name, novel title, selected chapter, Codex list | `APPEARANCE_PARTS`, the left panel |
| Writing | prose (named "chapter") | the chapter box |
| Writing, only if a sample note shows them | reading, fields | not drawn on the storytelling side; **left out** |

Left out: display, title, library header, placed, unplaced, data label, data, bar name (the library side's).

## 5. The colour regions the specimen draws (§3.3)

Taken from `theme/purposes.css`, where the specimen shows them. Kenny's names go in once supplied (decision 182, point 13 says they exist in Appendix A, which I haven't been given: **it wasn't in what I received**).

| Purpose | Shows in the specimen |
|---|---|
| `editor-bg` (bg0) | the chapter box, note and controls cards |
| `panel-bg` (bg_dim) | the three panels behind the cards |
| `raised-bg`, `raised-hover` | buttons, chapter selector |
| `border` | control outlines |
| `decoration` | the special-characters icon, quiet icons |
| `text`, `text-muted` | prose, hints, muted rows |
| `stats` | the stats row |
| `accent`, `text-on-accent` | navigator names (as text), highlighted rows |
| `focus-ring` | keyboard focus |
| `selection`, `selection-inactive` | selected text |
| `find-match`, `find-match-outline`, `find-current` | find in the specimen |
| `codex`, `codex-rest`, `codex-ring` | the Codex list |
| `emphasis-bold`, `-italic`, `-bold-italic` | bold, italic in the prose |
| `link`, `quote-edge`, `code-bg`, `table-head` | the notes' dressing |
| `alert-*` (five fills, five edges) | the notes' five alerts |
| `guide`, `guide-faint` | scene break, guides |
| `chars`, `chars-off` | the special-characters icon |
| `trouble` | the invalid-hex border |
| `small-heading` | small headings |

**Left out (transparent):** `scrim`, `shadow`. **Left out (not drawn):** data, bars, heat, covers, placed, unplaced, library header, notices (the notice colours could be shown by a sample notice; cheap, so I'd include it if Kenny wants).

**Two scoping problems found:**
1. **The colour choices are `:root[data-…-colour]` rules.** Inside the theme mode's own root they won't apply, so the sandbox must set the purposes directly and not rely on the attribute rules. It reads the project's current *resolved* values (the computed purpose values) to start.
2. **Text-region purposes are derived** (`--purpose-codex: var(--purpose-text)`, `--purpose-selection: …choice-blue`, `--purpose-codex-ring: var(--purpose-focus-ring)`). The brief wants each region to hold its own value. Setting every one to a literal in the sandbox root does that, but it means Codex-colour, selection-colour and the emphasis settings are *frozen to their current value* in the sandbox. That matches "no shared slot, no derived colour".

## 6. Contrast pairings proposed

Text regions against the background they are drawn on:

| Text | Against |
|---|---|
| `text`, `emphasis-*`, `link`, `table-head` | `editor-bg` |
| `text-muted` | `editor-bg` and `panel-bg` |
| `stats`, `small-heading`, `codex` (rest) | `panel-bg` |
| `text` | `selection` |
| `text-on-accent` | `accent` |
| `codex` text on its highlight | `codex` (the panel's colour on it) |
| `text` | each of the five `alert-*-fill` |

Large text (3:1) is any style at 24 px or more, or 19 px bold or more.

## 7. The two engine checks: not done

- **Colour picker** (`<input type="color">`) in WKWebView and WebView2, with no new permission: **not yet checked.** Nothing in `src` uses one. It needs a try in the built app (Mac) and the Windows runner. Until then, the swatch only shows the colour.
- **Clipboard:** `navigator.clipboard.writeText` isn't used anywhere in `src`, and `capabilities/main.json` grants no clipboard plugin. In a Tauri webview it works only in a secure context after a user gesture, and the CSP doesn't block it, but WKWebView's behaviour needs checking in the built app. **If it fails, §3.6 says stop.** A fallback of `document.execCommand("copy")` from a hidden selected textarea needs no permission; I'd try that second.

## 8. Not yet done

- **The passages from *Hereward the Wake*.** I haven't proposed any. I won't write out Kingsley's text from memory: it needs to be taken from a real copy and checked. I need to be told where to take the text from, or to fetch a public-domain copy, which I haven't done.
- **The Codex entries' outline** (§2.3).
- **Where the specimen's files live:** proposal `src/ui/theme-mode/specimen/` (bundled), attribution in `Code Attributions.md`.
- **The 2x mock-ups** in `docs/theme-mode-mockups/`: four pictures.
- **Appendix A's names:** not in what I received.

## 9. Questions for Kenny

1. **Sessions:** do nothing on entering (recommended), or end the session? (§3)
2. **A refusing backend for the sample project** (recommended), or a component option? (§1)
3. **Is a `View ▸ Theme Mode` menu item in `lib.rs` within "no new Rust command"?** (§3)
4. **Appendix A:** please paste it; it wasn't attached.
5. **The passages:** shall I fetch a public-domain copy to pick from, and from where?

## 10. Rulings of decision 183, and what follows from them

1. **Session:** nothing. The theme mode never feeds the recorder and entering or leaving it doesn't end a session. §1 of the brief is amended to say so (no change to `flipFace`).
2. **The sample project:** a sandbox `AppModel` over a real in-memory `Project` (0.17 layout: series, novel, chapters, Codex, and the history and session data the stats read), built from the bundled specimen files, over a **new, purpose-made, read-only store in `src/`**. `memoryBackend` and `memoryProject` stay in `test/`. The store's write methods **throw**. The sandbox model never starts the watcher, settings sync, backups, fingerprints, history or session recording.
   - **How the Codex actions are made inert (proposal):** the Codex list's actions all go through the project's write methods (`run()` in `codexTree.ts`, which catches a throw and shows a "Could not…" notice). So refusing at the store is the safety, not the UI. For the UI, the sandbox model is built with `running.readOnlyReason` set: the list already reads `readOnly()` and greys its create, rename, drag and archive routes in a read-only project. **I have not yet confirmed that read-only mode disables every one of them (the strip buttons, drag, keyboard rename, the filter), and the brief wants the strip's buttons to keep their rest and hover looks.** That check, and the screen reader's "sample" naming, come with the build. If the read-only look differs (a notice banner, greyed buttons), I'll report it as a difference.
3. **Stats:** try the sample project's own history and session data first. Not tried yet (needs the store).
4. **Menu:** `View ▸ Theme Mode` in `lib.rs` is allowed.
5. **Colour scoping, and everything opened outside the sandbox's root:** the sandbox sets a literal for every purpose on its own root element. **Floating surfaces drawn in the page's body** (the shortcode popup, the tooltips, popovers, the floating menus and the chapter selector's dropdown, per the guidance that the popup "is drawn in the page's body so nothing clips it") **sit outside the root, so they'd take the app's values, not the sandbox's.** Proposed fix: the sandbox's values are set on `document.body` (a class and inline custom properties on `body`, removed on leaving) and not on an inner element. Everything then inherits them, whether inside the root or in the body, and leaving removes them, restoring the app's own look exactly. The app's own values live on `:root`, so `body` overrides them while the mode is open and nothing leaks after. **Not yet checked: which surfaces are appended to `document.documentElement` rather than `body`** (a custom property set on `body` wouldn't reach those). I'll grep for that at the build and, if any, set the values on `documentElement` instead and remove them on leaving. A test opens each floating surface in the mode and compares its computed colour.
6. **Appendix A:** **not received.** The message said an updated brief would follow; it hasn't arrived. The region table in §5 is still by purpose name.
7. **Passages:** below.
8. **Still to do:** the four mock-ups (not started: they depend on Appendix A's names and the card split), the colour-picker check in the built app and the Windows runner (see §11), the Codex outline.

## 11. The picker and the clipboard

Not proven. What I can say without the built apps:
- **`<input type="color">`** exists in both WKWebView and WebView2, and uses the system's own colour panel. Neither needs a Tauri permission, since it is a web feature. **Unproven:** that WKWebView in a Tauri window opens the panel, and that the CSP (`default-src 'self'`) doesn't affect it. It needs a try in the built app, which means asking Kenny to quit his running copy first (`pgrep` shows one running now), and a run on the Windows runner. I haven't touched his copy.
- **Clipboard:** `navigator.clipboard.writeText` and the `execCommand("copy")` fallback are both permission-free in a webview after a user click. **Unproven in the built app, same reason.** Per §3.6, if neither works, stop.

## 12. The passages (Project Gutenberg #7815, fetched for development only, kept outside the repository)

Gutenberg titles it *Hereward, the Last of the English*. Chapter lengths are whole-chapter word counts from the plain-text edition; "quotes" is the count of opening curly quotes. Candidates run 1,500 to 3,000 words with dialogue.

| | Chapter | Words | Dialogue | Why |
|---|---|---|---|---|
| A | XXIX, "How Sir Dade brought news from Ely" | about 2,190 | densest (about 4.4 per 100 words) | Ely and the camp at Cambridge: gives the Fens/Ely entry a use. Whole chapter, no cut |
| B | XIV, "How Hereward rode into Bruges like a beggarman" | about 1,900 | about 2.6 | Torfrida appears 26 times. Whole chapter, no cut |
| C | XIII, "How Hereward won Mare Swallow" | about 2,870 (cut to about 2,500 at a scene break) | about 2.9 | Martin Lightfoot is named once, so he'd be thin |

Opening lines, one each: A "A month after the fight, there came into the camp at Cambridge…"; B "The spring and summer had passed, and the autumn was almost over…"; C "On a bench at the door of his high-roofed wooden house sat Dirk Hammerhand…".

**My pick: B**, since Torfrida and Hereward are both in it, and A as the second if Kenny wants Ely. Martin Lightfoot appears in none of the three as a main part, so his Codex entry would be written for the specimen. **Not done:** the preparation into Kenny's house style (curly quotes are already Gutenberg's; the dashes, ellipses and italics come after the choice). Chapter V (2,664 words, Princess of Cornwall) and XVI (2,882 words) also fit.

## 13. The Codex outline (proposal)

Seven entries, written fresh, a few lines each, each carrying some of the dressing so that together they cover bold, italic, bold italic, a link, a block quote, inline code, a table and the five alerts:
- **Hereward** (Character), **Torfrida** (Character), **Martin Lightfoot** (Character)
- **The Fens** (folder-note, Location) holding **Ely** (Location) and **Crowland** (Location)
- **The Mare Swallow** (Item).

## 14. Where the files go

`src/ui/themeMode/specimen/` (the prose, the Codex entries and the project builder), bundled. The attribution (Kingsley, 1866, public domain; no Project Gutenberg name) goes in `Code Attributions.md` under a "Specimen text" heading.

## 15. Decision 184: the changes to Appendix A, and the purposes they need

**The message held only the changes, not Appendix A itself.** The base list of names (the `sur-`, `dec-`, `txt-`, `acc-`, `ntc-`, `cdx-` rows and their mapping to today's purposes) is still missing, so §5's table is still by purpose name and I can't yet say which regions are "to confirm". Please paste Appendix A whole.

What the changes need, against `purposes.css` as it stands. Each new purpose starts at today's value, so nothing changes in the app.

| Region (Kenny's name) | Today | New purpose needed? |
|---|---|---|
| `ntc-<kind>` and `ntc-<kind>-edg` (error, warning, information, success) | `notice-<kind>-fill` and `-edge` | No: both exist, eight in all |
| `sur-editor-fmh` and `-edg` (find match) | `find-match`, `find-match-outline` | No |
| `sur-editor-cmh` and `-edg` (current match) | the same fill as `find-match`, with `find-current` as the outline | **Yes:** `find-current-fill`, starting at bg2. The edge is the existing `find-current` |
| `txt-body-emp-bld`, `-itl`, `-bit` | `emphasis-bold`, `-italic`, `-bold-italic` | No |
| `sur-editor-bqu` (block-quote fill) | none: quotes have no fill today | **Yes:** `quote-bg`, starting at `editor-bg`'s value, so quotes look as now. The dressing's quote rule has to read it. A change to `editor.css`, display only |
| `sur-editor-bqu-edg` | `quote-edge` | No |
| `txt-accent-sc` (chosen shortcode option), `txt-accent-hst` (chosen history tab) | the text on the accent is `text-on-accent`; the brief says these two are exceptions starting at bg1 | **Yes, two:** `text-on-accent-shortcode` and `text-on-accent-history`. **Not yet found in the CSS where today's exceptions are**, so I can't confirm "today's bg1" |
| `cdx-highlight-fg` | dropped | No: text and icons on the Codex highlight stay `panel-bg` |
| `cdx-ring` | `codex-ring`, which becomes the text colour when the Codex colour is green | **Changes:** it takes its own literal, starting at green. In the sandbox the green rule doesn't apply because the sandbox sets literals. **In the app the rule stays** unless Kenny wants it gone there too; the brief only speaks of the theme mode and Copy theme |
| `sur-scrim`, `dec-shadow`, `dec-shadow-mdl` | `scrim`, `shadow` (the modal's deeper shadow is a separate literal) | `dec-shadow-mdl` has **no purpose**: the modal's shadow is written out. Named for the scheme only, so none is added and it isn't a row or copied |
| Named regions the specimen can't show | various | A row marked "not shown here", and included in Copy theme at its current value |

**Questions:**
1. **`cdx-ring`:** does dropping the green-to-text switch apply to the app too, or only to the theme mode and Copy theme? The two would otherwise disagree for a green Codex colour.
2. **"Today's bg1" for the two accent exceptions:** where are they drawn? I'll find them at the build, but if you know them, say.

## 16. Decision 185: rulings recorded

- **Passage: chapter XXIX.** Codex entries are the people and places named in it, so the prose and the list agree (§13's outline is replaced when the chapter is prepared; Martin Lightfoot is out unless he is in it. He is not: the chapter names no Martin, Torfrida or Fen).
- **Inert Codex actions:** not `readOnlyReason`. The sandbox model's own action layer (`create`, `rename`, `move`, `archive`, type change and the rest of `AppModel`'s Codex methods) does nothing; the throwing store stays the safety net. The strip's buttons are drawn as on a writable project, so they keep their rest and hover looks. **Unbuilt, so unconfirmed.** One caveat to check at the build: `codexTree.ts` calls the project directly in places (`project()` in its `run`), not only `model`, so some actions may bypass the model's action layer. If so, the store's refusal fires and the notice "Could not…" shows. I'll report which.
- **Colour scoping:** literal values inline on `documentElement` while the mode is open, removed however it is left (leave, Escape, close, a thrown error). Inline custom properties beat `:root[data-…-colour]` rules because inline style outranks any selector, and the rules set the same purposes; a test measures it. Tests: after leaving, no inline purpose value remains, and the app's computed look equals the look before entering.
- **Settings is disabled while the theme mode is open** (the menu item and ⌘, / Ctrl+,): add to `menuState`.
- **Built-app try-outs and a Windows runner run** once Kenny has quit his copy and `pgrep` shows nothing.

## 17. Appendix A surveyed (decision 184)

Names used exactly as written, in Appendix A's sections and order. "Rows" is what the theme mode draws; **N** means a new purpose (starting at today's value). Where the specimen shows each is in the last column.

| Section | Name | Purpose(s) set | Shows in the specimen |
|---|---|---|---|
| Surfaces | `sur-panel-bg` | `panel-bg` | the three panels |
| | `sur-editor-bg` | `editor-bg` (and `length-rail`, its rail, which today equals bg0; see below) | chapter box, cards |
| | `sur-raised-bg` | `raised-bg` | buttons, selector |
| | `sur-raised-hvr` | `raised-hover` | hover |
| | `sur-scrim` | none | scheme only, no row, not copied |
| Decoration | `dec-border` | `border` | control outlines |
| | `dec-shadow`, `dec-shadow-mdl` | `floating-shadow`, `shadow` | scheme only |
| | `dec-drag` | `decoration` | drag handles, quiet icons |
| | `dec-border-err` | `trouble` | the invalid-hex border only |
| Text | `txt-body` | `text` | prose, labels |
| | `txt-muted` | `text-muted` | hints |
| | `txt-stats` | `stats` | stats row |
| | `txt-heading-sml` | `small-heading` | small headings |
| | `txt-heading-lib`, `txt-data-lbl`, `txt-data-val` | `library-header`, `data-label`, `data-value` | **not shown here** (library side) |
| Accent | `acc-base` | `accent` | navigator names, highlighted rows |
| | `txt-accent` | `text-on-accent` | text on the accent |
| | `txt-accent-sc` **N** | the chosen shortcode option's text | the popup, when a shortcode is typed |
| | `txt-accent-hst` **N** | the chosen history tab's text | **not shown here** (the history dialog) |
| | `acc-ring-fcs` | `focus-ring` | keyboard focus |
| | `acc-ring-heat` | `heat-ring` | **not shown here** |
| Notices | the four `ntc-*` and `-edg` pairs | `notice-*-fill`, `-edge` | **not shown here** unless a sample notice is cheap (it is: a notice is a kit component, so I'd show four) |
| Editor | `sur-editor-sel` | `selection` | selected text |
| | `sur-editor-isl` | `selection-inactive` | selection without focus |
| | `sur-editor-fmh` and `-edg` | `find-match`, `find-match-outline` | find |
| | `sur-editor-cmh` and `-edg` | `find-current-fill` **N**, `find-current` | find, current match |
| Dressing | `txt-body-emp-bld`, `-itl`, `-bit` | `emphasis-*` | prose |
| | five alert pairs | `alert-*-fill`, `-edge` | the notes |
| | `sur-editor-bqu` **N**, `-edg` | `quote-bg` **N**, `quote-edge` | a quote in a note |
| | `sur-editor-cde`, `txt-link`, `txt-table-hdr` | `code-bg`, `link`, `table-head` | the notes |
| ~~Buttons~~ | ~~`sur-button-std`, `sur-button-dsb`~~ | ~~`chars`, `chars-off`~~ | gone with the special-characters button (Brief 31); a theme file that names them still opens, and nothing in it is rewritten |
| Codex | `cdx-main` | `codex` | the list |
| | `cdx-icons-rst` | `codex-rest` | strip icons |
| | `cdx-ring` | `codex-ring`, own literal | focus ring on a row |

**Answers to the brief's questions:**
- **Where the two accent exceptions are drawn today:** both use `--purpose-raised-bg` (bg1): the chosen shortcode option (`editor.css:314`, `.sf-shortcode-option.is-selected`) and the chosen history tab (`overviews.css:92`, `.sf-history-tab.is-chosen`, with hover). The two rules switch to the new purposes. Same value, no visible change.
- **Anything else drawn in `trouble`:** only two rules, `kit.css:223` and `base.css:136`, both the invalid-field border. Red elsewhere (failed notices, the caution alert) comes from the notice and alert purposes, which have their own names.
- **Which rows would need a second colour:** none of the *named* regions do. But three things Appendix A leaves unnamed are drawn in the specimen and are not covered:
  1. **The chapter length bar's rail and fill** under the chapter box (`length-rail`, `length-bar`): data colours, "left as now". The rail is bg0, today the same as `sur-editor-bg`. **If the author changes `sur-editor-bg`, the rail stays bg0 unless it follows.** Proposal: it follows `sur-editor-bg` (no new region).
  2. **`guide` and `guide-faint`:** drawn only in the overviews, so not in the specimen. Unnamed and left.
  3. **The data-bar colours and the covers** in the specimen's navigator or stats: none drawn on the storytelling side.
- **A second colour that the brief's rule "each region has its own value" would need:** the `--purpose-codex` text colour is also used for the Codex highlight's *background* (the highlight is the Codex colour, with the panel's colour on it). So `cdx-main` sets both the text and the highlight fill. That is one colour doing two jobs, as Appendix A says, and not a second colour.

**Not in Appendix A but set by it:** `sur-button-std` is the chars icon at rest and open; hover is "the brightest background", which today is the same bg4, so there's no separate hover region.

## 18. Decision 186 and the mock-ups

- **The chapter length bar's rail follows `sur-editor-bg`**, with no new region.
- **Notices:** a "Show sample notices" button in the controls card's notices section raises one notice of each kind through the real notice component, in its real place and stack. Each is marked as a sample (in its text and to the screen reader), dismissable, cleared on leaving; real notices still appear as normal. With the button the `ntc-` rows count as shown.
- **Mock-ups** in `docs/theme-mode-mockups/` (2x PNGs over a screenshot of the real storytelling side in the preview, `_base-storytelling.png`; only the new parts drawn): `1-no-note.png`, `2-split-note-open.png` (intended 40 / 60; the picture's is about 37 / 63), `3-sections-open.png`, `4-leaving-dialog.png`. **They are quick static mock-ups, not the real components:** the colour rows show a few regions only (all of them are in §17), the note's text is a placeholder, and the right panel is 262 px wide because the preview window is 1280 px (the app's own minimum is 288 px).

## 19. The stats, and the picker and clipboard try-out (decision 187)

**The stats panel can take its figures from a model it is given, with no change to `faces/stats.ts`.** Read from the code, not tried:
- Everything it reads comes through the model: `getBookWordStats(project, book)` (the `wordcount.md` history, from the project's index, plus the live chapter totals), `sessionContext(model)` (`readSessions(project)`, from the index, and `running.settings.values`), `project.wordCount(path)`, `running.sessions?.live()` (optional chaining: absent means no session and "0m"), `running.settings.values.showSessionReadout`, and `model.nav`.
- So a sandbox `AppModel` whose `running` holds the sample project (with a `wordcount.md` history and session files in it) and settings values, and **no `sessions` recorder**, feeds it as it is.
- **Things the sandbox model needs, none a change to the stats panel:**
  1. **`setStatsCount` and `persistSoon`:** `setStatsCount` calls `persistSoon()`, which writes the machine settings. The sandbox model overrides `persistSoon` to do nothing (in-memory), so cycling the count writes nothing.
  2. **Dates:** today's and the week's figures use the real clock (`todayISOInEngland()`), so the sample history is generated relative to the day the mode is entered, or "today" would read 0.
  3. **The history button** calls `openHistoryDialog(model)`, which reads the same sample data, so it should open as it is. It would show the specimen's own numbers.
- **Unverified until built:** that `readSessions` finds session files placed in the in-memory project, and the `sessions` path format.

**The picker and clipboard try-out: not done.**
- I built a throwaway try-out for this Mac's architecture only (a debug build, uncommitted, on a scratch branch, with a small probe: a colour input, a copy button, and a status line). It was never committed. The probe is saved outside the repository.
- **The screen is locked** (`CGSSessionScreenIsLocked` is true), so the window never appeared and nothing could be driven. A locked screen is refused and never worked around, so I stopped.
- **Clean-up:** I ended the test copy, which was the only storyForge running (yours was quit), and removed its temporary home. No `caffeinate` of mine remains. The one sleep assertion left is `powerd`'s own. The scratch branch is deleted. **The try-out build is left in the (untracked) build folder** so a retry needs no rebuild; I'll delete it when the check is done.
- **The Windows runner check: not done.** It would need a throwaway workflow that builds a probe and then something that clicks in WebView2, and nothing in the repository can drive WebView2's colour picker or clipboard. I haven't pushed a workflow for it. What I can say is §11: both are web features that need no Tauri permission. **Kenny's Windows friend could press a probe button, if wanted.**

## 20. The picker and clipboard, tried in the built app (Mac, WKWebView)

The same probe build as §19, driven by accessibility actions only (no real clicks), on a throwaway home folder, after the screen was unlocked.
- **Clipboard: works.** An accessibility press of the probe's copy button put the probe's text on the clipboard (read back with `pbpaste`). The button tries `navigator.clipboard.writeText` and falls back to `execCommand("copy")`; **I couldn't read the status line to say which of the two did it**, but one of them works with no new permission, plugin or dependency. So §3.6's stop doesn't apply on the Mac. Proposal: use `navigator.clipboard.writeText` with the `execCommand` fallback.
- **Colour picker: inconclusive.** The colour input is exposed as a colour well (`AXColorWell`), but an accessibility press opened no panel (the app still had one window). WebKit may need a real mouse click as a user gesture before it opens the system colour panel. **A real click is a last resort under the project's rules, so I didn't make one.** Options: Kenny presses the probe's colour well himself, or I do one real click if he says so, or the swatch only shows the colour (§3.3's fallback).
- **Windows: not tried** (§19).

**Clean-up:** the test copy is ended (only my own process; none of Kenny's), `caffeinate` of mine is gone, the temporary home is removed. The try-out build is still in the untracked build folder; I'll delete it with `cargo clean`'s usual care once the picker question is settled, and not before.

## 21. The library side and the history (Brief 27, decision 205)

- **Getting there:** the flip icon beside the palette button at the foot of the right panel ("Show the storyForge side"), or View ▸ Flip Side. The library side's own flip icon goes back. The real window's side and tab are never touched.
- **What is real:** the panes are the app's own, over a `SandboxModel` and an in-memory sample. New chapters, plot notes and choices work and are forgotten on leaving; covers and unarchiving do nothing.
- **The sample** has two invented novels beside the real one, three covers' states (a picture, none, one that can't be read), two archived items, and five months of history generated relative to today.
- **The right panel** shows the chosen chapter or novel above the controls (40 / 60) on the novel and series tabs, and the controls alone on Codex and archive.
- **The history** opens in the centre, not in a dialog, so its colours can be changed beside it. Escape, its icon, flipping and the notices tab close it; the chapter keeps its text and caret.
- **The rows:** each side lists only what it draws. Rows added since 1.14.0 carry `since` in `regions.ts`; a theme that doesn't name one leaves it as the project's own keys draw it.
- **Panel widths** are those of the view in sight, and Save writes each view that changed.

## 22. The three sections (Kenny, 30 December 2026)

- **The toggles** are a card of their own at the very top of the right panel (`sectionSwitch.ts`): Storytelling, Editing, storyForge. They are one choice out of several, drawn as the family guide's 9.2.1 says (30 December 2026). The flip icon and View ▸ Flip Side still work, and the toggles follow them.
- **Each section lists only what its side draws.** Editing shares storytelling's left panel and chapter, so it lists the same rows, plus its tools' own colour, `edt-mark` ("underline beneath finds", `--purpose-edit-mark`), which had no row before. It carries `since`, so an older theme leaves it as the app draws it. A colour listed in two sections is one colour: changing it changes both.
- **The notices tab is storytelling's alone.** Leaving that section with it open shows the colours tab and puts the chapter back. This replaces §21's flipping to storytelling when the tab is opened.
- **The editing section** has the real tools (`editingTools.ts`) over the specimen, above the controls (40 / 60), with Repeated words open so its underlines show. An open Codex entry takes the tools' place; the underlines stay.
- **With the palette maker open,** choosing a section closes it, asking first about unsaved rows.
