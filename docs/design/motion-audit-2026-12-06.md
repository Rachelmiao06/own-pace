# Motion audit, 2026-12-06

Lens: Emil Kowalski's "7 Practical Animation Tips". The interface should feel like it's listening: it answers a press
straight away, things grow out of what opened them, and nothing makes you wait.

Tips: **1** press scale · **2** never from `scale(0)` · **3** warm tooltips · **4** strong ease-out · **5** origin-aware
popovers · **6** fast, and no motion on things done tens of times · **7** blur on state swaps.

New tokens (`src/shared/tokens.css`): `--op-ease-out: cubic-bezier(0.23, 1, 0.32, 1)`,
`--op-ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--op-duration-press: 120ms`, `--op-duration-fast: 150ms`,
`--op-duration-base: 200ms`, `--op-press-scale: 0.97`, `--op-enter-scale: 0.96`, `--op-swap-blur: 2px`.
`--op-ease` now points at `--op-ease-out` and `--op-duration` at 200 ms, so everything already on the tokens gets the
new curve at once.

## The card on YouTube (`panel-v2.css`, `panel-v2.ts`)

| Element | Now | Tip | Change |
|---|---|---|---|
| Card opening (off pill → card) | appears at once | 2, 5 | fades in from `scale(0.96)`, 200 ms ease-out, origin top right (the switch) |
| Settings view (gear) | appears at once | 2, 5 | same enter, origin top right (the gear) |
| Day picker (Schedule this video) | appears at once | 2, 5 | same enter, origin top left (its button) |
| Speed choice | appears at once | 2, 5 | same enter; origin top left when under its chip, bottom left when above |
| Every button | no press feedback | 1 | `scale: 0.97` on `:active`, 120 ms ease-out (the `scale` property, so it never fights a `transform`) |
| Ack toast ("Speed 1.25×") | opacity, 250 ms `ease` | 2, 4 | opacity + `scale(0.96 → 1)`, 200 ms ease-out |
| Start ↔ Pause / next words | text swaps at once | 7 | words arrive through 2 px blur, 200 ms |
| Skip the talking ↔ ✓ Talking skipped | text swaps at once | 7 | blur swap |
| Edit moves ↔ Done editing | text swaps at once | 7 | blur swap (the row morph stays as it is) |
| "Better moves are ready" notice | appears at once | 2, 7 | enters from `scale(0.96)` + blur; a changed line blurs in |
| Tooltip | 400 ms delay, 250 ms fade, every time | 3 | first one waits and fades (150 ms); any other within 800 ms shows at once, no fade |
| "Next" moment layer | opacity, 250 ms `ease` | 4, 6 | tokens: 200 ms ease-out |
| Switch knob, track | 250 ms `ease` | 4 | tokens: 200 ms ease-out |
| Chevrons, list caret | rotate, 250 ms `ease` | 4 | tokens: 200 ms ease-out |
| Off pill in the player (autohide) | opacity 0.25 s `ease` (typed in) | 4 | tokens |
| Listening dot pulse, reading band | 2 s / 1.8 s `ease`, infinite | 4 | `--op-ease-in-out` (a loop, not an enter) |
| Cutting ticks | 300 ms `ease`, staggered | 4 | tokens (ease-out) |
| Timeline fill, playhead | 1 s linear | — | unchanged: it tracks time |
| Row drag, settle, morph, strike, glow (#156) | spring | — | unchanged |

## My Week and Library (`public/week.html`, `src/pages/week/`)

| Element | Now | Tip | Change |
|---|---|---|---|
| Buttons | `scale(0.97)` on `:active`, 120 ms, typed-in curve | 1, 4 | tokens (press duration, press scale, ease-out) |
| ⋯ menu, day menu, Add from Library menu (`#mw-menu`) | appears at once | 2, 5 | enters from `scale(0.96)`, 200 ms; origin top right when it hangs left from its ⋯, top left otherwise |
| Schedule, Add to calendar, phone windows (`<dialog>`) | appear at once | 2 | enter from `scale(0.96)` + opacity, origin centre; the backdrop fades |
| Toast ("Removed · Undo") | appears at once | 2 | enters from `scale(0.96)`, origin bottom centre |
| My version list open / closed | appears at once | 7 | list blurs in (2 px), 200 ms; chevron turn on tokens |
| View change (calendar ↔ library) | 180 ms view transition, typed-in curve | 4 | tokens |
| Sidebar switch | `ease`, typed-in curve | 4 | tokens |
| Day card hover background | 250 ms | 6 | removed: hovered tens of times |
| Day column hover background, day button hover | 250 ms | 6 | removed |
| Hover reveals (⋯, + Add workout, + goal, ✕, day hint) | 250 ms fade | 6 | 150 ms (still a reveal, but quick) |
| Split grip | 0.25 s typed in | 4 | tokens |
| Drag lift, settle, reorder slide | spring | — | unchanged (#156) |
| Fresh / located glows (2.4 s – 5 s) | long fades | — | unchanged: they are notes, not motion you wait on |

## Popup (`public/popup.html`)

| Element | Now | Tip | Change |
|---|---|---|---|
| Buttons | no press feedback | 1 | press scale |
| Day picker | appears at once | 2, 5 | enters from `scale(0.96)`, origin top left |
| Switch | tokens (`ease`) | 4 | tokens now ease-out |

## Phone page (`src/pages/play/index.html`)

| Element | Now | Tip | Change |
|---|---|---|---|
| Buttons, badge | opacity 0.85 / background on `:active` | 1 | plus press scale |
| Videos sheet | slides up, 250 ms `ease` | 4 | 200 ms ease-out (a sheet slides from its edge: no scale) |
| Landscape list | slides in from the right | 4 | same |
| Floating video row | opacity, `ease` | 4 | tokens |
| Progress fill | linear | — | unchanged |

## Reduced motion

Every surface keeps or gains a `prefers-reduced-motion: reduce` block: no press scale, no enter scale, no blur;
fades become instant. The card's swap helper adds no class when the user asks for less motion.
