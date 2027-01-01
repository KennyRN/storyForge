# volcanicMole's Story Studio

Story Studio (formerly storyForge) is a desktop app for writing a novel or a series. Your writing lives in plain markdown files in a folder you choose, so it is always yours, readable in any editor and on GitHub. The app is for **macOS**, and there is now a **Windows preview** (see below).

The Obsidian plugin that used to live here continues as [storytellingForge](https://github.com/KennyRN/storytellingForge).

## Installing on a Mac

1. Download `Story-Studio_<version>_universal.dmg` from the [releases page](../../releases). It runs on Apple Silicon and Intel Macs.
2. Open the `.dmg` and drag Story Studio to Applications.
3. Open Story Studio. The first time, macOS says it can't verify the app, because it is signed with a free ad-hoc signature rather than by Apple.
4. Open **System Settings ▸ Privacy & Security**, scroll down to the message that Story Studio was blocked, and choose **Open Anyway**. Enter your password if asked, then open the app again and confirm.

macOS asks only once. If it says the app is "damaged", run `xattr -dr com.apple.quarantine "/Applications/Story Studio.app"` in Terminal and open it again.

## Installing on Windows (preview)

The Windows version is a **preview**: it has been tested by automatic tests on a Windows machine at GitHub and by one tester, not used for months as the Mac one has. **Keep a copy of your writing somewhere else**, and try it on the sample project first (`Story-Studio-sample-project.zip` on the same page; `docs/windows-test.md` is a short checklist). It is for 64-bit Windows 10 and 11.

1. Download `Story-Studio_<version>_windows-preview_x64-setup.exe` from the [releases page](../../releases).
2. Run it. It installs for your own account only and needs no administrator rights. If Windows doesn't have Microsoft's WebView2 (Windows 11 does, and most Windows 10 machines), the installer fetches it: that is the installer's one network request, and Story Studio itself makes none.
3. Windows shows **"Windows protected your PC"**, because the installer isn't signed by a paid certificate. Choose **More info**: the dialog then names the file and says **"Publisher: Unknown publisher"**, which is expected for this installer. Then choose **Run anyway**.
4. **If there is no "Run anyway" button, stop and tell Kenny** (open an issue or message him). Do not turn off SmartScreen or Smart App Control for Story Studio, and do not change any security setting to get past it: the preview is not worth that.

## If you already have storyForge

Story Studio is the same app under a new name. Your projects open as before, and your settings and recent projects carry over. It installs beside the old copy, so quit storyForge first, then remove it once Story Studio is running:

- **Mac:** move storyForge from Applications to the Bin.
- **Windows:** uninstall storyForge in Settings ▸ Apps, and leave **"Delete the application data" unticked**. Both names share those settings, so ticking it clears them in Story Studio too.

## Checking a download is genuine

Every download is built by GitHub from this repository and carries a signed build-provenance attestation. With the [GitHub CLI](https://cli.github.com):

Every download is built by GitHub from this repository and carries a signed build-provenance attestation. With the [GitHub CLI](https://cli.github.com):

```sh
gh attestation verify Story-Studio_<version>_universal.dmg --repo KennyRN/storyForge
gh attestation verify Story-Studio_<version>_windows-preview_x64-setup.exe --repo KennyRN/storyForge
```

It succeeds only for a file GitHub built from this repository.

## Good to know

- **Story Studio makes no network requests, and never updates itself.** New versions come from the releases page.
- **Back up your writing.** Story Studio is young. It saves carefully, never overwrites what it hasn't seen and keeps its own backups inside your project, but a copy of your folder somewhere else is still wise.
- **Reporting a problem:** open an [issue](../../issues).

## Building it and changing it

You need Node.js, Rust (with `rustup target add aarch64-apple-darwin x86_64-apple-darwin`) and Xcode Command Line Tools.

```sh
npm ci
npm test                      # the TypeScript tests
(cd src-tauri && cargo test --workspace)
npm run app:dev               # run it in development
npm run app:build             # a universal .app and .dmg, in src-tauri/target/universal-apple-darwin/release/bundle/
```

`npm run ui:preview` serves the interface in a browser for development. `AGENTS.md` and the `docs/` folder explain how the project is organised and the rules it keeps. A build made on your own Mac carries your folder paths inside it, so don't share it; share the downloads from the releases page.

## Licence

MIT, in [LICENCE.md](LICENCE.md). Fonts and icons keep their own licences: see `Font Licences.md`, `Icon Licences.md` and `Theme Licences.md`.
