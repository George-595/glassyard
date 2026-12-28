# Spacing, edges and corners

One page of rules, so nobody has to think about it and two pages built a month apart line up.
The steps are Tailwind's (`p-4` is 16px). A size typed by hand (`px-[13px]`, `rounded-[20px]`)
fails `npm run check:craft`; a real exception carries `craft-ok: <reason>`.

## Boxes

| Box | Corner | Space inside | Examples |
|---|---|---|---|
| **Surface**: sits on the page | `rounded-lg` (14px) | `p-4` (16px); `p-3` for a toolbar or small tile, and at the sides of a `KpiTile` under 175px wide | `Card`, `Panel`, `KpiTile`, `StatTile`, the `DataTable` frame |
| **Inset**: sits inside a surface | `rounded-md` (10px) | `p-3` (12px) | `Notice`, an empty or failed chart, a Kanban card |
| **Control** | `rounded-sm` (8px) | `px-2.5`, 36px tall (32px in a toolbar, 48px on touch) | `Input`, `NativeSelect`, `Button` |
| **Mark** | under 6px | none | a checkbox, a swatch, a heat cell |

- **A box is never rounder than the box it sits in.** Pressed close against an edge, its corner is the
  outer corner less the gap: a segmented control is 14px, the gap is 4px, so its pill is 10px.
- **A surface inside a surface** (a table in a card) keeps its corner; prefer no second surface at all.

## One line down the left

- **In one box, everything starts on the same line:** the title, the words, the first icon, the field.
- **A hover wash steps out, the words do not.** A list row, a checkbox row or a nav link needs room round
  its words for the wash; give the row that room and move it out by the same amount (`px-2` with `-mx-2`).
- **A control's invisible parts do not count.** A slider's groove, not its thumb's travel, meets the edge.
- On a desktop the top bar and the page share one edge, 24px. On a phone the page keeps 16px and the bar 12px,
  because its round buttons carry their own space.

## Space between

| Between | Gap |
|---|---|
| a label and its field, a title and its line of help | `gap-1` or `gap-1.5` |
| things that belong together (buttons in a row, list rows) | `gap-2` |
| a heading and its content, fields in a form, tiles in a row | `gap-4` |
| sections of a page | `gap-6` (`Stack gap={5}`) |

The gap inside a group is always smaller than the gap round it: that is what says "these go together".

## Borders

- One edge per surface. Between rows, a hairline (`border-border-subtle`) that runs edge to edge.
- **A border that shows a state must not move anything.** Draw it as an inset shadow, or keep its width
  when it is off. (A 3px border for "selected" on collapsed table cells pushed every table 3px off its frame.)
- Something empty takes no space: an unused error line gives back its gap.

## Headings side by side

Titles in cards that share a row sit on one line, with or without a button beside them (`Section` does this for a
button up to 36px, the default with a mouse; a 48px touch button moves its title 6px).
