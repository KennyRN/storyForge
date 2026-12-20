# Windows Chromium interface tests: the typing flakes (decision 203)

**Found before 1.14.0, not caused by it.** On the Windows runner (Chromium, `typing.ui.ts` and `chars.ui.ts` together, one run each), the failures were counted on `main` (v1.13.0, `92d3103`) and on `theme-mode` (`7f1c4dc`):

| | runs | runs with a failure | tests that failed |
|---|---|---|---|
| main (v1.13.0) | 11 | 5 | popup beside a field near its edge (3 runs); elision list (1); synopsis Tab, no popup (1) |
| theme-mode | 8 | 4 | synopsis Tab, no popup (3 runs); smart-punctuation switch (2); elision list (1); name-autocorrect switch in a plot note and in the synopsis (1); Escape dismisses the popup, a 30 s page-load timeout (1) |

`chars.ui.ts` failed in none of the 19 runs, including the two Chromium failures noted at decision 185 (the character going in at the selection, and ⌘Z in the plot note): they did not reproduce, so they are not behaviour of the special-characters box in Chromium and were timing in a loaded run. The same tests fail on both versions (the elision list and the synopsis Tab case on each), and the rate is about the same, so they predate 1.14.0.

**The next fix, from `main` after the release, ahead of other work:** make `typing.ui.ts` steady on Windows (a wait for the element or the popup rather than a fixed delay; settle after opening Settings before the first click), then make the Windows Chromium job blocking. The tests above are the list to start with.
