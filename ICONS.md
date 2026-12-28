# Icons

The kit's icons are `packages/ui/src/icons/Icon.tsx`. Most follow Lucide (ISC, see
`packages/ui/THIRD_PARTY_NOTICES.md`); icons Lucide does not have, or where its nearest match
said the wrong thing, are drawn for the kit with the `draw-icons` skill (my-toolkit). This file
holds the rules a new icon must follow.

## Origin

Lucide's outline look, kept so drawn icons sit beside the ported ones: even strokes, round
caps and joins, rounded corners, true proportions, no ornament, one tone.

## Rules (viewBox units)

- Canvas `0 0 24 24`; live area 2–22 (keyshapes reach 2.5–21.5; circles r 9.5–10).
- Draw with stroke 2, `stroke-linecap="round"`, `stroke-linejoin="round"`, `fill="none"` on the root.
- Corners: rx 2 on large containers, 1–1.5 on small parts.
- Colour: `currentColor` only. Solid parts (a dot that is a data point) set
  `fill="currentColor"` on themselves; a 1px-radius dot reads at 16px.
- Gaps: at least 2 units between separate parts (1.25px at 16px).
- Detail: two or three parts per icon at most; shown at 16px in nav, 20px on cards.

## Sizes

One drawing and **one line thickness, 1.5px on screen, at every size** (`icons/stroke.ts` works it out),
so two icons side by side look like one set. It matches the 13px semibold label an icon usually sits by.
Never pass `strokeWidth`. Five sizes; `check-rules` (`icon-sizes`) refuses any other size under 24, on one line or split over several.

| Size | Where |
|---|---|
| 12 | a mark or a chevron: a tick, a cross, an arrow (a detailed drawing clogs) |
| 14 | beside words in a control or a label |
| 16 | the default: menus, navigation, lists |
| 18 | alone in a top bar or toolbar button |
| 24 | the phone's tab bar, an empty state |

Bigger than 24 is a drawing and keeps its proportions.

## Decisions

- One thickness (28 Dec 2026): a fixed 2-unit stroke came out anywhere from 1px to 2px. GitHub's
  icons are 1.5px at 16 and 24, and Atlassian's are 1.5px too (IBM's go the other way and scale). Drawn at 1.5px, everything from 14px up stays clear.

- Drawn, not ported (1 Dec 2026): `globe` (was `shield` for Sites), `receipt` (was `tag` for
  Bills), `briefcase` (was `package` for Studio), `shapes` (was `panel-left` for the Kit),
  `frontier` (was `chart` for the Strategy Frontier), `candlestick` (was `table` for Trading),
  `trade` (was `zap` for the Kraken trader), `box-in` / `box-out` (were `arrow-down` /
  `arrow-up` for scanning stock in and out), `tablet` (was `monitor` for wall tablets).
- `trade` replaced a coin pair, which at 16px read as a CD. `box-in`/`box-out` replaced an
  in-tray, which read as the existing `download`.
- Brand marks (GitHub) are not redrawn: a redrawn logo reads as fake.

## Neighbors

Render new icons beside `home`, `search` and `chart`.
