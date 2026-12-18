# Theme mode (Brief 25): H1 survey, partial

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
