# Progress bars (Brief 29)

The chapter bars' overrun and name, from the Forge: Temper method (`docs/forge-temper/`). **This overrides decisions 153 to 158 for the overrun's look and the name's colour;** the cut end past 300% (decision 154's shape, decision 158's V) stands.

## As built

- **Roles** (`theme/purposes.css`, `tokens.ts`): `--purpose-progress-track` (the rail, the data frame), `-fill` (the data colour), `-over` (the data colour 80% with bg_dim, in OKLab), `-over-pattern` (the fill) and `--purpose-on-progress` (bg_dim). The app's palette is now Forge: Temper (`src/ui/theme/forge-temper.css`); the fill follows the data colour (aqua, flash-b01, by default), and its ground past the target is that colour's dark partner (flash-b02 for aqua). The five roles are theme regions too (`prg-*`).
- **Past the target:** `.sf-bar-over`, a child of the bar from the target's position to the bar's end, in progress-over with diagonal stripes ("/", 45 degrees) in progress-over-pattern, from the target to the bar's end: one pattern at every size, a repeating gradient. A stripe is the bar's height / 5 thick, clamped to 4 to 6 px, and the repeat is twice that (8 px bar: 4 px stripes; 26 px bar: 5.2 px). The chapter length bar under the chapter box has the same (`.sf-length-over`). This replaced the first chevron pattern.
- **The name, two-tone:** the lower copy in the text colour; the upper copy in on-progress inside `.sf-bar-name-clip`, a box the size of the fill (with its cut end), so it shows only over the fill and overflow. Both are hidden from a screen reader.
- Past 300% the bar still runs to the row's end with the V cut; the overflow and the upper name copy take the same cut.
- The novel's progress bar (segments) is unchanged.
