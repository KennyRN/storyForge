# Font Licences

Story Studio ships its fonts (SN Pro, and since Brief 13 five more, below), inside the app, and loads it from there (the app makes no network requests). It is used unmodified: the files are exactly as published, so the font keeps its name.

---

## SN Pro

- **Authors:** SN Pro Authors (derived from Nunito, by The Nunito Project Authors)
- **Source:** https://github.com/supernotes/sn-pro
- **Licence:** SIL Open Font License, Version 1.1
- **Files:** `shared/theme/fonts/SNPro-VariableRegular.woff2` and `shared/theme/fonts/SNPro-VariableItalic.woff2`. The combined `SNPro-Variable` file is not used.
- **Where it's used:** the chapter editor, Codex notes, the plot-note, synopsis and series-description fields, and the Codex list.
- **Copyright notice:**

```
Copyright 2024 SN Pro Authors (https://github.com/supernotes/sn-pro)
Copyright 2014 The Nunito Project Authors (https://github.com/googlefonts/nunito)
```

The full licence text is in `shared/theme/fonts/OFL.txt`, which is also shipped inside the app as `OFL.txt` (in the app's Resources folder).

---

## Brief 13: five more families

Chosen by the author for the storytelling side (docs/navigator.md). Each is licensed under the **SIL Open Font License, Version 1.1**, is shipped exactly as supplied (the font files are unmodified; Fraunces ships as the supplied `.woff2`, the others as the supplied `.ttf`; only the file names of Fraunces were shortened, because the supplied ones contain brackets), and is loaded from the app only. Each licence is beside its files in `src/ui/theme/fonts/<family>/OFL.txt` (Atkinson Hyperlegible Next's, which documentForge uses too, in `shared/theme/fonts/atkinson/OFL.txt`) and shipped in the app's Resources folder as `OFL-<family>.txt`.

| Family | Copyright | Source | Files |
|---|---|---|---|
| Aleo | Copyright 2018 The Aleo Project Authors | https://github.com/AlessioLaiso/aleo | `aleo/Aleo-Variable.ttf`, `Aleo-VariableItalic.ttf` |
| Atkinson Hyperlegible Next | Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors | https://github.com/googlefonts/atkinson-hyperlegible-next | `atkinson/AtkinsonHyperlegibleNext-Variable.ttf`, `-VariableItalic.ttf` |
| Courier Prime | Copyright 2015 The Courier Prime Project Authors | https://github.com/quoteunquoteapps/CourierPrime | `courier-prime/CourierPrime-{Regular,Bold,Italic,BoldItalic}.ttf` |
| Fraunces | Copyright 2018 The Fraunces Project Authors | https://github.com/undercasetype/Fraunces | `fraunces/Fraunces-Variable.woff2`, `Fraunces-VariableItalic.woff2` |
| Sofia Sans, Sofia Sans Semi Condensed, Sofia Sans Condensed | Copyright 2019 The Sofia Sans Project Authors (no Reserved Font Name) | https://github.com/lettersoup/Sofia-Sans | `sofia-sans/SofiaSans{,SemiCondensed,Condensed}-Variable.ttf` and `-VariableItalic.ttf` (six files, variable weight axis 1 to 1000, real italics; the Extra Condensed width is not bundled) |
| ~~Inter~~ | Copyright (c) 2016 The Inter Project Authors | https://github.com/rsms/inter | **Removed in 1.10.0** (its files, its `@font-face` and its place in every font list; Sofia Sans takes its defaults). A project that stored `Inter` for a part draws that part's default and the key is never rewritten. |

## Brief 20: Sono (the dressing's code)

Chosen by Kenny (7 November 2026) as the face for code in every editor, replacing Courier Prime for that use (Courier Prime stays one of the Appearance fonts). **SIL Open Font License, Version 1.1** (`shared/theme/fonts/sono/OFL.txt`), shipped exactly as supplied (unmodified; the file is renamed).

| Family | Copyright | Source | Files |
|---|---|---|---|
| Sono | Copyright 2020 The Sono Project Authors | https://github.com/sursly/sono (the Google Fonts download Kenny supplied, `Fonts/Sono/Sono-VariableFont_MONO,wght.ttf` with its `OFL.txt`) | `sono/Sono-Variable.ttf` (the same file, renamed: a weight axis 200 to 800 and a MONO axis 0 to 1) |

Used only through `--font-code`, with `font-variation-settings: "MONO" 1` and the weight of the surrounding text. It is not in the Appearance font lists.

