# Forge: Temper

Version 1.0

A dark theme of warm accents on blued steel. Its colours follow the temper colours of heated steel: straw and bronze, through purple and violet, to blue. Amber is the anchor. Blue, its near-complement, is the restrained counterpoint. Four flash colours complete the circuit of the wheel between them.

Muted in chroma, warm in accent, comfortable in contrast.

## Structure

- **Two anchors:** amber (87°) and blue (255°) sit almost opposite each other on the colour wheel.
- **One companion each:** bronze (50°) beside amber, violet (284°) beside blue.
- **Two bridges:** grey-green (165°) joins the anchors through the greens, purple (327°) through the reds. They are near-complements of each other.
- **Neutrals:** raven blue-black surfaces on a faintly warm near-black base.
- **Text:** a quietened amber, the same hue as the accent at about half its strength.

Hue angles are OKLCH.

## Palette

| hex code | name | description |
|---|---|---|
| d8bb78 | amber-an00 | amber anchor, accent, filled buttons with dark text, heat-map ring |
| b29251 | amber-sh01 | darker accent text, pressed state |
| 98783b | amber-sh02 | borders, icons, large text |
| 896931 | amber-sh03 | rules, dimmed or disabled accent |
| dac597 | amber-tn01 | hover on accented items |
| 2b2e33 | ambient-dk00 | ambient anchor, working surface |
| 44474c | ambient-dk01 | raised surface, borders, heat-map empty |
| 515459 | ambient-dk02 | surfaces, fills |
| 5e6167 | ambient-dk03 | surfaces, fills |
| 6c7075 | ambient-dk04 | rules, non-text detail |
| 7b7d81 | ambient-dk05 | large muted text, icons, borders |
| 95979a | ambient-dk06 | muted text at any size |
| 242422 | base-dk00 | app background |
| 829fc4 | blue-an00 | blue anchor, links, secondary colour |
| 6080a6 | blue-sh01 | borders, icons, large text |
| 527197 | blue-sh02 | rules, non-text detail |
| 446288 | blue-sh03 | fills, raised surfaces |
| 365478 | blue-sh04 | selected or active surface |
| 29496f | blue-sh05 | selected or active fill, labels in amber or blue-tn01 |
| a5bddb | blue-tn01 | link hover, text on blue fills, links inside notifications |
| e59e77 | flash-a01 | flash a, bronze, light |
| cc8760 | flash-a02 | flash a, bronze, dark |
| 87c0a6 | flash-b01 | flash b, grey-green, light, heat-map top, progress fill |
| 6ba38b | flash-b02 | flash b, grey-green, dark, progress overflow |
| a8a6fa | flash-c01 | flash c, violet, light |
| 9192d5 | flash-c02 | flash c, violet, dark |
| d09dcf | flash-d01 | flash d, purple, light |
| b887b7 | flash-d02 | flash d, purple, dark |
| ed8683 | notification-error | error or caution flash |
| 4b302f | notification-error_bg | error or caution background |
| 42b9ad | notification-important | important flash |
| 1d3f3b | notification-important_bg | important background |
| 79b5e5 | notification-info | information flash |
| 253a4b | notification-info_bg | information background |
| 8ac66a | notification-success | success flash, focus ring |
| 2f3d28 | notification-success_bg | success background |
| e5ad45 | notification-warning | warning flash |
| 43361f | notification-warning_bg | warning background |
| bcaa8d | text-dk00 | body text |

## Naming

Every palette colour is named in one shape: family, two-letter marker, two-digit number. 00 always marks an anchor, and the number counts steps away from it.

| marker | stands for | used on | meaning |
|---|---|---|---|
| an | anchor | amber, blue | the family's base colour, always 00 |
| tn | tint | amber, blue | lighter than the anchor |
| sh | shade | amber, blue | darker than the anchor |
| dk | dark | ambient, base, text | belongs to the dark theme |
| lt | light | ambient, base, text | belongs to the light theme (planned) |

- **`tn` and `sh` name a direction.** A tint is always lighter than its anchor and a shade always darker, in both themes.
- **`dk` and `lt` name a theme.** The same amber and blue ramps serve both themes; ambients, base and text have a set for each.
- **Ambients:** 00 is the working surface, and the numbers step away from it towards the text. A given number does the same job in both themes.
- **Base and text:** each is its own family, because neither is a step on the ambient ramp.

### Flash colours

The four flash colours are lettered in wheel order: by ascending hue angle, starting from red at 0° and running through yellow, green and blue to purple. Each is a pair: 01 is the light step, 02 the dark step.

| name | colour | hue | temper stage |
|---|---|---|---|
| flash a | bronze | 50° | bronze, c. 260 °C |
| flash b | grey-green | 165° | grey-green, c. 330 °C |
| flash c | violet | 284° | violet, c. 280 °C |
| flash d | purple | 327° | purple, c. 270 °C |

The anchors sit in the same sequence: amber (87°) falls between flash a and flash b, and blue (255°) between flash b and flash c.

A new flash takes its letter from its hue angle, and later flashes are re-lettered to keep the order.

### Notifications

Notifications are named by meaning, in full words, with no numbers. They say what a colour is for, where the palette's own colours say what a colour is. The plain name is the flash; `_bg` is its background.

When listed by severity: error, warning, important, info, success.

## Temper colours

The theme takes its name from the oxide colours that appear on polished steel as it is reheated. Temperatures are approximate and vary by source and steel.

| temper stage | palette colour |
|---|---|
| straw | amber anchor and ramp |
| bronze, red-brown | flash a |
| purple | flash d |
| violet to dark blue | flash c |
| bright and pale blue | blue anchor and ramp |
| grey-green | flash b |
| blued steel | the raven ambients |

## Roles

Roles say what a colour is for. Apps refer to roles, never to palette colours directly; each theme maps the roles to its own colours.

| role token | colour | use |
|---|---|---|
| surface-base | base-dk00 | app background; inset areas such as inputs and code blocks |
| surface | ambient-dk00 | panels, editor, cards, dialogs |
| surface-hover | 373a3f (derived) | hovered row or ghost button: a 50% OKLab mix of ambient-dk00 and ambient-dk01 |
| surface-raised | ambient-dk01 | chips, pressed or raised controls; not for small body text |
| surface-raised-2 | ambient-dk02 | one level above raised |
| border | ambient-dk01 | decorative borders and dividers |
| border-strong | ambient-dk05 | borders that must be seen: inputs, outline buttons |
| rule | ambient-dk04 | table rules, non-text detail |
| text | text-dk00 | body text and headings |
| text-muted | ambient-dk06 | secondary text at any size |
| text-muted-large | ambient-dk05 | large secondary text and inactive icons only |
| text-disabled | ambient-dk05 | disabled labels (default) |
| accent | amber-an00 | the accent: active items, primary buttons, key icons |
| accent-hover | amber-tn01 | hover on accented items; pair with a second cue |
| accent-pressed | amber-sh01 | pressed state, darker accent text |
| accent-disabled | amber-sh03 | dimmed or disabled accent |
| on-accent | ambient-dk00 | text and icons on an accent fill (7.3:1) |
| link | blue-an00 | links, always underlined |
| link-hover | blue-tn01 | link hover and focus; links inside notifications and on hovered rows |
| selected | blue-sh04 | selected or active surface |
| selected-strong | blue-sh05 | selected or active fill |
| on-selected | amber-tn01 | label on a blue fill; amber-an00 and blue-tn01 also pass |
| selection-bg | blue-sh05 | text selection highlight (default) |
| selection-text | amber-tn01 | selected text (default) |
| focus-ring | notification-success | 2px ring with a 2px gap |
| progress-track | ambient-dk01 | progress bar track; its end marks the target |
| progress-fill | flash-b01 | progress up to the target |
| progress-over | flash-b02 | progress past the target: the ground of the chevron pattern |
| progress-over-pattern | flash-b01 | chevron bands over progress-over |
| on-progress | ambient-dk00 | title over the fill or the overflow |
| heatmap-empty | ambient-dk01 | heat-map cell with no activity |
| heatmap-top | flash-b01 | highest heat-map level; steps between are mixed in OKLab |
| heatmap-ring | amber-an00 | heat-map ring, drawn with a gap |

Roles marked (default) are sensible starting values that have not been tested in an app.

The ten notification colours are used under their own names.

**Division of labour:** amber is for foreground accents (text, icons, lines, filled buttons); blue is for surfaces (selection, active rows). Deep amber surfaces are avoided because they read as warnings.

## Twins

Blue and amber shades are matched in lightness to the ambient steps, so each grey has a coloured twin at the same depth.

| lightness | ambient | amber | blue |
|---|---|---|---|
| 0.675 | ambient-dk06 | amber-sh01 | (blue-an00, close at 0.69) |
| 0.59 | ambient-dk05 | amber-sh02 | blue-sh01 |
| 0.54 | ambient-dk04 | amber-sh03 | blue-sh02 |
| 0.49 | ambient-dk03 | | blue-sh03 |
| 0.44 | ambient-dk02 | | blue-sh04 |
| 0.40 | ambient-dk01 | | blue-sh05 |

Amber's shade numbers are offset by one from blue's, because amber's anchor is lighter and needs one more step to reach the same depth.

## Design rules

- **Brightness ceiling:** no colour exceeds a lightness of 0.83 (amber-tn01). The theme contains no white or near-white.
- **Amber's hue:** the shades turn slightly towards bronze as they darken, from 87° at the anchor to 79° at amber-sh03.
- **Blue's hue:** held at about 255° throughout, with colour strength rising slightly in the shades so they stay blue.
- **Ambient tint:** the surface greys (dk00 to dk04) carry the full raven tint; the text greys (dk05 and dk06) carry a lighter one.
- **Flash lightness:** light steps share one lightness (0.76); dark steps share one contrast on the working surface (4.7:1).
- **Notification backgrounds:** one lightness and one tint strength, each in its own flash's hue.
- **Lightness, not tint, carries contrast.** Alternates and retints keep lightness fixed, so contrast figures stay valid.

## Accessibility

Checked against WCAG AA. Lightness and distances are OKLCH and OKLab.

### Contrast

| use | colours | on base | on ambient-dk00 |
|---|---|---|---|
| small text | text-dk00 | 6.9 | 6.0 |
| small text | ambient-dk06 | 5.3 | 4.65 |
| small text | amber-tn01, amber-an00, amber-sh01 | 9.2, 8.4, 5.3 | 8.1, 7.3, 4.6 |
| small text | blue-tn01, blue-an00 | 8.1, 5.7 | 7.1, 5.0 |
| small text | flash 01 steps | 7.0 to 7.5 | 6.1 to 6.6 |
| small text | flash 02 steps | 5.3 to 5.4 | 4.7 |
| small text | notification flashes | 6.2 to 7.7 | 5.4 to 6.7 |
| large text, icons, borders | ambient-dk05, amber-sh02, blue-sh01 | 3.8 | 3.3 |

- Notification flash on its own background: 4.7:1 or better.
- Body text on a notification background: 5.1:1 or better.
- Focus ring: 3:1 or better on every surface up to ambient-dk03.

### Usage rules

1. Small text sits on the base or ambient-dk00. On ambient-dk01 and above, body text is 4.1:1, which suits large text only. On a hovered row (surface-hover) body text is 5.0:1, but muted text and blue-an00 fall short.
2. Inside notifications, use body text. The muted grey is about 4:1 there.
3. Inside notifications, links use blue-tn01. blue-an00 is 4.2 to 4.4:1 there.
4. Text on a blue fill uses amber or blue-tn01. Body text on blue-sh05 is 4.1:1.
5. Links are always underlined.
6. Error is never shown by colour alone: pair it with an icon or the word.
7. Every notification keeps its icon and title.
8. The focus ring keeps its gap, and green is never used as an outline for any other state.
9. Flash colours used as tags carry a text label.

### Colour vision

The notification flashes share nearly the same lightness (0.72 to 0.78), so they are told apart by hue. Under simulated colour blindness these pairs become near-identical:

| condition | pair | consequence |
|---|---|---|
| red-green | error and body text | error text reads as ordinary text |
| red-green | error and muted grey | error text reads as muted text |
| red-green | success and amber | focus ring matches the accent |
| red-green | success and flash a | green and bronze tags look alike |
| red-green | error, warning and success backgrounds | callouts differ by icon and title only |
| blue-yellow | success and flash b; info and important | rare; same remedy |

This is acceptable because colour is never the only signal: rules 5 to 9 above cover each case.

## Applying the theme to an app

This section is written so that a developer or a coding agent can apply Forge: Temper to any app from this file alone.

### Ground rules

1. **Two layers.** Define every palette colour once, then define the roles as references to them. Components use roles only. No hex code appears outside the token definitions.
2. **Do not invent colours.** If a role is missing, follow "When something is missing" below.
3. **Dark theme only.** This file defines no light theme. Do not generate one.
4. **Brightness ceiling.** Nothing lighter than amber-tn01. No white, and no pure black for text.
5. **Colours are sRGB hex.** Convert to the platform's format without altering them.
6. **Colour is never the only signal.** Errors, notifications and tags carry an icon or a label.

### Tokens

CSS custom properties. For other platforms (a theme object, Tailwind config, asset catalogue), keep the same names and the same two layers.

```css
/* Forge: Temper 1.0 - dark theme. Palette layer: what each colour is. */
:root {
  --amber-an00: #d8bb78;
  --amber-sh01: #b29251;
  --amber-sh02: #98783b;
  --amber-sh03: #896931;
  --amber-tn01: #dac597;

  --ambient-dk00: #2b2e33;
  --ambient-dk01: #44474c;
  --ambient-dk02: #515459;
  --ambient-dk03: #5e6167;
  --ambient-dk04: #6c7075;
  --ambient-dk05: #7b7d81;
  --ambient-dk06: #95979a;

  --base-dk00: #242422;

  --blue-an00: #829fc4;
  --blue-sh01: #6080a6;
  --blue-sh02: #527197;
  --blue-sh03: #446288;
  --blue-sh04: #365478;
  --blue-sh05: #29496f;
  --blue-tn01: #a5bddb;

  --flash-a01: #e59e77;
  --flash-a02: #cc8760;
  --flash-b01: #87c0a6;
  --flash-b02: #6ba38b;
  --flash-c01: #a8a6fa;
  --flash-c02: #9192d5;
  --flash-d01: #d09dcf;
  --flash-d02: #b887b7;

  --notification-error: #ed8683;
  --notification-error_bg: #4b302f;
  --notification-important: #42b9ad;
  --notification-important_bg: #1d3f3b;
  --notification-info: #79b5e5;
  --notification-info_bg: #253a4b;
  --notification-success: #8ac66a;
  --notification-success_bg: #2f3d28;
  --notification-warning: #e5ad45;
  --notification-warning_bg: #43361f;

  --text-dk00: #bcaa8d;

  /* Role layer: what each colour is for. Components use these only. */
  --role-surface-base: var(--base-dk00);
  --role-surface: var(--ambient-dk00);
  --role-surface-hover: #373a3f;
  --role-surface-raised: var(--ambient-dk01);
  --role-surface-raised-2: var(--ambient-dk02);
  --role-border: var(--ambient-dk01);
  --role-border-strong: var(--ambient-dk05);
  --role-rule: var(--ambient-dk04);
  --role-text: var(--text-dk00);
  --role-text-muted: var(--ambient-dk06);
  --role-text-muted-large: var(--ambient-dk05);
  --role-text-disabled: var(--ambient-dk05);
  --role-accent: var(--amber-an00);
  --role-accent-hover: var(--amber-tn01);
  --role-accent-pressed: var(--amber-sh01);
  --role-accent-disabled: var(--amber-sh03);
  --role-on-accent: var(--ambient-dk00);
  --role-link: var(--blue-an00);
  --role-link-hover: var(--blue-tn01);
  --role-selected: var(--blue-sh04);
  --role-selected-strong: var(--blue-sh05);
  --role-on-selected: var(--amber-tn01);
  --role-selection-bg: var(--blue-sh05);
  --role-selection-text: var(--amber-tn01);
  --role-focus-ring: var(--notification-success);
  --role-progress-track: var(--ambient-dk01);
  --role-progress-fill: var(--flash-b01);
  --role-progress-over: var(--flash-b02);
  --role-progress-over-pattern: var(--flash-b01);
  --role-on-progress: var(--ambient-dk00);
  --role-heatmap-empty: var(--ambient-dk01);
  --role-heatmap-top: var(--flash-b01);
  --role-heatmap-ring: var(--amber-an00);
}
```

`--role-surface-hover` is the one derived value. Where the platform supports it, compute it instead: `color-mix(in oklab, var(--ambient-dk01) 50%, var(--ambient-dk00))`.

### Surfaces and elevation

- The app background is surface-base. Everything the user reads or edits sits on surface.
- Show elevation with a border, not a lighter fill. Body text needs the contrast of surface; on surface-raised it drops to 4.1:1.
- A dialog or popover is surface with a 1px border, plus a soft black shadow if the platform has one. Behind a modal, dim the app with base-dk00 at about 70% opacity.

### Components

| component | treatment |
|---|---|
| panel, card, editor | surface, with a 1px border in border where it needs an edge |
| hovered row | surface-hover; link labels switch to link-hover; no muted text (3.9:1) |
| selected row | selected-strong with on-selected label, or surface with a 3px accent edge |
| primary button | accent fill, on-accent label; hover accent-hover; pressed accent-pressed |
| secondary button | transparent, 1px border-strong, text label; hover: border and label in accent |
| ghost button | text label; hover surface-hover |
| destructive button | notification-error fill with on-accent label (5.4:1), plus an icon or clear wording |
| disabled control | surface-raised fill, text-disabled label |
| text input | surface-base fill, 1px border-strong, text; placeholder in text-muted |
| invalid input | 1px notification-error border, plus an icon and a message |
| checkbox, switch (on) | accent fill with on-accent mark; off: border-strong outline |
| tooltip | surface-base fill, 1px border, text |
| divider | border; table rule: rule |
| scrollbar | thumb ambient-dk03, hover ambient-dk04, no track |
| tag or badge, filled | a flash 01 colour as fill with on-accent label (6.1:1 or better) |
| tag or badge, outline | label and 1px border in a flash 01 colour |
| notification, callout, toast | its `_bg` as fill, 3px edge and icon and title in its flash, body in text, links in link-hover |
| code block | surface-base fill, text |
| icon | inactive text-muted-large, active text, selected accent |
| heading | text; accent for at most one level |
| focus | 2px focus-ring outline with a 2px offset, on every focusable control |
| text selection | selection-bg with selection-text |
| progress bar | see Progress bars below |

"Large text" means about 24px and up at normal weight, or about 19px and up in bold.

### Progress bars

A bar shows progress towards a target, such as a chapter's word count against its target length. The track's length is the target; the fill grows along it and may run past its end.

- **Track:** progress-track.
- **Fill, up to the target:** progress-fill, inset slightly inside the track.
- **Overflow, past the target:** progress-over, with chevron bands in progress-over-pattern pointing in the direction of growth. The pattern starts "peak first": the first chevron's arms are hidden under the solid fill and only its point shows, so the fill appears to end in an arrowhead at the exact position of the target.
- **Title, two-tone:** draw the title twice in the same position. The lower copy, in text, sits over the track. The upper copy, in on-progress, is clipped to the fill and overflow. The title is then readable at every fill level, including where the fill's edge crosses a word. An empty bar may use text-muted for its title.
- **Thin bars:** where a bar is too thin for the pattern to read (under about 16px), use solid progress-over with no pattern.

Chevron geometry, for a fill of height H (reference values for H = 30):

| measure | value | at H = 30 |
|---|---|---|
| repeat distance | 0.4 H | 12 |
| band width | 0.2 H | 6 |
| peak run (how far the point leads the arms) | 0.267 H | 8 |
| phase | shifted back by the peak run | -8 |

One band, as a polygon at H = 30: `0,0 6,0 14,15 6,30 0,30 8,15`, repeated every 12 and offset by -8 from the start of the overflow.

Contrast: fill against track 4.5:1; title on the fill 6.6:1, on the overflow 4.7:1 or better, on the track 4.1:1 (large text). The two greens of the pattern are close by design (1.4:1); the peak, not the texture, marks the target.

### Syntax highlighting (suggested)

All of these pass 4.5:1 on surface and surface-base.

| token | colour |
|---|---|
| plain text, variables | text-dk00 |
| comments, punctuation | ambient-dk06 |
| keywords | flash-c01 |
| strings | flash-b01 |
| numbers, constants | flash-a01 |
| functions | blue-tn01 |
| types, classes | flash-d01 |
| tags, attributes | amber-an00 |

### Charts and data

- Series colours, in order: amber-an00, blue-an00, flash-a01, flash-b01, flash-c01, flash-d01, then the flash 02 steps.
- Do not use notification colours for data series; they carry meaning.
- Gridlines in border, axis labels in text-muted.
- A sequential scale (such as a heat map) is two palette colours mixed in OKLab in equal steps. Reference, five levels from ambient-dk01 to flash-b01: 44474c, 556361, 658178, 76a08f, 87c0a6.

### When something is missing

In this order:

1. Use an existing role whose meaning fits.
2. Use a palette colour directly and record it as a new role in this file.
3. Derive a colour from two palette colours with an OKLab mix, or by placing a palette colour at reduced opacity over a surface.
4. If nothing fits, stop and ask. Do not add a new hue.

Any new pairing must meet 4.5:1 for small text and 3:1 for large text, icons and the borders of controls (WCAG 2 contrast ratio), and stay under the brightness ceiling.

### Procedure for a coding agent

1. Find how the app currently defines and applies colour (variables, theme object, config, assets, hard-coded values).
2. Add the palette tokens and the role tokens in the app's own mechanism, keeping these names.
3. Replace every existing colour with a role, using the component table. Remove hard-coded values.
4. Check each text and background pairing against the usage rules under Accessibility.
5. Apply the focus ring to every focusable control.
6. Report, do not guess: list anything that had no matching role, any pairing that falls short on contrast, and any place where colour was the only signal.

### Done when

- No colour value appears outside the token definitions.
- Components reference roles, not palette colours.
- Small text sits only on surface-base, surface or surface-hover, or on a fill listed above.
- Every notification has an icon and a title; every link is underlined; every focusable control shows the focus ring.
- Nothing is lighter than amber-tn01.

## Accepted compromises

- **Warning sits close to the amber accent** (0.050). Links are blue for this reason, and warnings always carry a background and an icon.
- **Flash b sits moderately close to important** (0.065).
- **amber-sh01 and flash-a02** share a lightness and sit 0.057 apart; **blue-an00 and flash-c02** sit 0.052 apart. Avoid using either pair side by side for different meanings.
- **Amber's hover is subtle,** because the tint stays inside the brightness ceiling.
- **The info background is the notification nearest the raven surface** (0.049). Its edge and icon carry it.
- **Amber has no deep shades** and **blue stops at sh05,** so neither has a fill dark enough for small body text.
- **Body text is AA, not AAA,** on the working surface (6.0:1).

## Later

- Light ambients, base and text (`lt`), with deeper partners for the flashes and notifications.
- Test the default roles (text selection, disabled text) in an app.
- Heat-map levels assigned by rank instead of raw count.
