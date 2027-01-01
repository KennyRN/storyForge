# The checking helper

Kenny, 1 January 2027. Harper (harper-core 3.2.0, Apache-2.0) does the editing side's spelling and grammar. It lives in **a small program of its own inside the app**, `storyforge-checker`, not in storyForge itself, so that documentForge can later find it in an installed storyForge and use it without carrying Harper.

## As built

- **The helper** is `src-tauri/checker`. It reads one JSON request per line on stdin and writes one JSON answer per line on stdout, until stdin closes. It opens no file and no connection. `{"op":"hello"}` gives its `protocol` and `version`; `{"op":"check","text":…,"words":[…]}` gives `spelling`, `grammar`, `verbs` and `passives`, each with places in UTF-16 units. `words` (Codex names, aliases and the word list) count as spelt correctly. **Change the shape of either and `PROTOCOL` goes up, in `checker/src/lib.rs` and `fs/src/checker.rs` together.**
- **The app's side** is `src-tauri/fs/src/checker.rs` (no Tauri, so documentForge can use it): it starts the helper when first asked, keeps it, checks the protocol, gives up after 20 s and starts a fresh one next time. The program is always the one beside the app; the window's one command, `check_text`, sends words and can't name a program.
- **In the window:** `AppController.checkText`, asked only by the editing tools, one question at a time. An answer about text that has changed since is dropped. If the helper can't be started the tools that need it show a dash and say so; the rest work.
- **Tenses** (`shared/checking/tenses.ts`, `speech.ts`; the verbs from `checker/src/verbs.rs`). Harper has no such check. The helper lists the verbs that plainly show a tense; the window leaves out speech, italics of three words or more, headings, code and names, and lists those outside the story's tense. That is Past or Present, as the author says in the tool, and until then whichever most of the chapter's verbs are in. **The choice is kept per novel in the machine settings** (`narrationTenses`), because a new key in the project folder needs a ruling.
- **Passive sentences** (`verbs.rs`): a form of "be" or "get" and a past participle. Words that mostly say how someone is ("tired", "married") are left out unless "by" follows.
- **Homophones** (`shared/checking/homophones.ts`): a list of sets with a short meaning for each word. It needs no helper.
- **Left out of Grammar:** Harper's matters of taste (style, readability, repetition, punctuation, capitals). Harper files some plain mistakes, "an mistake", "bigger then" and "its cold" among them, with those: such rules are let in by name (`ALSO_GRAMMAR`). Harper itself misses "This are a mistake".

## Building it

`scripts/build-checker.mjs` builds the helper and puts it in `src-tauri/binaries/` (not committed); `src-tauri/tauri.bundle.conf.json` tells the bundler to take it, with Harper's licence. That file is given by `--config` in `npm run app:build` and the release workflow only, so `cargo test` and a plain check need no built helper. `npm run app:dev` and the browser preview build it with cargo's `helper` profile: Harper is far too slow unoptimised. The first build takes a minute or two.

## Not yet proved

The built Mac app and the Windows installer with the helper inside. Bundling was tried on Linux, where the helper lands beside the app.
