# Changelog

What changed for someone who installs Glassyard, newest first. A change your app must act on is marked **Breaking**,
with the fix. `glassyard`, `@glassyard/ui`, `@glassyard/server` and `@glassyard/colors` share one version.

## 1.4.0

Spacing, edges and corners now follow one page of rules, `docs/SPACING.md`, and icons another, `ICONS.md`. Nothing in your code has to change, but
most screens move by a few pixels, so look at yours after you upgrade.

- Surfaces have the same corner: `KpiTile`, `StatTile`, the `DataTable` frame and the glass sign-in card match `Card` (14px), and the
  figures in a `KpiTile` start on the same line as the words in a `Card`. Boxes drawn inside a card are no longer
  rounder than the card.
- `DataTable`: the header and the row lines reach the frame's left edge. They started 3px in. A sticky header has
  the same shade as one that scrolls.
- The words of a `FeedList`, `ActionList`, `Checkbox`, `RadioGroup` or `Thinking` row line up with the heading above
  them. The hover wash steps out to the side instead.
- `Slider` and `RangeSlider`: the groove runs the full width, level with the label.
- A clearable `DatePicker` or `DateRangePicker` no longer draws its clear button over the calendar icon.
- `FormField` takes no extra space while it has no error, so a field in a toolbar is level with the buttons beside it.
- `PasswordInput`: Show / Hide sits inside the field, and `PasswordStrength` is as wide as the field.
- `ActivityHeatmap`: the weekday names stay in view while the weeks scroll. They could be cut in half.
- `TimeField` shows 09:30 as one time, and the hours under `TimeRange` stay inside it.
- `Section`: titles side by side are level, with or without a button beside them (up to 36px, the default with a mouse).
- **Icons have one line thickness, 1.5px, at every size up to 24.** It used to follow the size, from 1px to 2px. The kit's
  small icons now come in five sizes: 12, 14, 16, 18 and 24. A bigger one is a drawing, and its line grows with it. Drop any `strokeWidth` you pass to `Icon`.
- **Amounts are in the sans.** `UsageMeter` still set its amounts in the monospace. Tabular numerals line up in a
  column without it. Keep `Num mono` for codes and ids.
- `buttonAttrs` takes a third argument, `'start'`, for button links stacked in a column.
- `Skeleton` takes `radius="lg"`, to stand in for a card.
- **`glassyard-check-craft` has a new rule, `off-scale`:** padding, margin, gaps and corners typed as px or rem
  (`px-[13px]`) fail it. Use a step (`px-3`), or give the reason in a `craft-ok:` comment.

## 1.3.1

- A `Sheet` or `DetailSheet` whose content was taller than the screen drew its footer over the last fields. The content
  now keeps its height and the footer comes after it. A `Sheet` with `fill` is unchanged.

## 1.3.0

- On a phone, the page no longer scrolls behind the open `AppShell` menu, and opening or closing the menu no longer moves it.
- An iPhone no longer zooms in when you tap into `CommandPalette`, `MultiSelect`, `TagInput`, `OtpField`, `Keypad`,
  `TimeField`, the text box of `ColourPicker` or a `seaGlass` `Composer`: their text is 16px on a touch screen.
- `lockPageScroll()` is now exported, for your own full-screen layer. It stops the page behind it, on an iPhone too,
  and returns the function that lets it go.

## 1.2.2

- On an iPhone or iPad, a `Sheet`, `SnapDrawer` or `CommandPalette` opened far down a long page now holds the page
  behind it still, as a `Dialog` has since 1.2.1. They used the page lock that could put a dialog off the screen.

## 1.2.1

- On an iPhone or iPad, a dialog opened far down a long page could appear at the top of the page, off the screen.
  While a dialog is open the page behind is now held where it was, and its scroll position comes back on close.
- In WebKit (Safari's engine), a dialog could shrink to its title and hide what was in it. It is now as tall as its content.

## 1.2.0

**One install.** `npm install glassyard` brings in the components and the server together. Import the part you
need (`glassyard/ui`, `glassyard/server/db`). The separate packages stay, and nothing you have needs to change.

**Databases**

- If `pg` or `mysql2` is missing, the error now says which one to install.
- `mysql://` addresses on your own machine work with a new MySQL 8 server. The latest `mysql2` refused them.
- On Postgres, `COUNT(*)` and `BIGINT` columns come back as numbers, as they always did on SQLite and MySQL. A
  value too large to be exact is still text.
- On Postgres, `true` and `false` can be saved in a 0/1 column. They are sent as 1 and 0, as on the other two.

  If your app runs on Postgres, look for two things: code that compares a count with text (`=== '5'`), and code that
  saves `true` into a text or JSON column, which now stores `1`. For those, send `'true'` or `JSON.stringify(value)`.
- The `@glassyard/server` guide has a database section: what to install, a first table, and what differs.

**Limits**

- Every limit per address now counts an IPv6 /64 block as one visitor: the site shield, sign-in, password
  reset and invitation links, and the agent sign-in. A home holds at least one such block, and changing
  address inside it used to start a new count. People who share a block, such as an office, share its
  limits, as they already do on one IPv4 address. The audit log and the session list still keep the address itself.
- New in `@glassyard/server/limits`: `visitorKey(address)`, the same key for an app's own limits.

## 1.1.0

Glasswork UI is now Glassyard, open source under the MIT licence.

- **Breaking**: `@apps/ui`, `@apps/server` and `@apps/colors` are now `@glassyard/ui`, `@glassyard/server` and
  `@glassyard/colors`. Every `glasswork-*` command is `glassyard-*`, and `glasswork-checks.json` is
  `glassyard-checks.json`. Nothing else in the code changed. An app that installs from
  `releases/` also changes the address: `glasswork-ui` to `glassyard`, and `apps-ui-` to `glassyard-ui-`.
- The packages can be published to npm as compiled JavaScript with types and finished CSS, for plain CSS,
  Tailwind CSS 4, Vite and Next.js.

## Before 1.1.0

The 1.0 versions were never on npm. Their notes are in [`docs/CHANGELOG-1.0.md`](docs/CHANGELOG-1.0.md).
