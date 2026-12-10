# Design system of Ibis Tutor

A calm notebook (fine dot grid), made modern: surfaces in layers with soft shadows, glass for the side columns, a gradient from ink blue to violet for the main action and a warm copper as the accent (exams, streaks, stars). Light and dark.

## Tokens in three layers (`src/renderer/src/theme/tokens.css`)

| Layer | Examples | When to change |
|---|---|---|
| **1. Primitives**: raw values | `--slate-50 … --slate-950`, `--indigo-*`, `--violet-*`, `--copper-*`, `--green-*`, `--red-*`, `--space-1 … 7`, `--radius-sm … xl`, `--text-xs … xl`, `--ease-out`, `--dur`, `--hit` | rarely |
| **2. Semantics**: what a value is for | `--paper` (background), `--sheet` (card), `--sheet-raised`, `--glass`, `--ink` (text), `--muted`, `--line`, `--blue` (main action), `--orange` (accent), `--good`, `--bad`, `--gradient`, `--ring` (focus), `--shadow-1/2/pop` | Light and dark swap this layer (dark also overrides a few component tokens: button shadow, input border, active nav, Ibis halo) |
| **3. Components**: values of one building block | `--btn-*`, `--card-*`, `--step-*`, `--input-*`, `--nav-*`, `--panel-*`, `--icon-*`; layout (`--sidebar-width`, `--panel-width`, `--content-max`, `--page-pad-x`); controls (`--control-h`, `--tile-size`, `--check-size`, `--bar-h` …); calendar and week chart (`--calendar-day-min`, `--chart-h` …) | when a building block should look different |

Rules:
- Components use only tokens, never raw colors or values. Exceptions are picture contents, for example the colors of the avatar drawings (`src/shared/views/avatars.ts`, `avatarDrawer.ts`).
- New colors are added first as primitives, then as semantic tokens. Only after that may components use them.
- The subject colors (`subject.color`) are data, the palette is in `src/shared/views/subjectColors.ts`. They tint tiles and calendars through `color-mix(…)` with the surfaces.
- **Breakpoints** are in `src/renderer/src/theme/breakpoints.ts` (`NARROW` 1100, `WIDE` 1500, `STEP_ROW` 600 for the container query of the step card, `SETTING_ROW` 560 for the rows of the settings), because CSS variables do not work in `@media` and `@container`: `@media (max-width: ${NARROW}px)`.
- Spacing goes in steps of 4, with in-between steps (`--space-1-5` = 6 px, `--space-2-5` = 10 px, `--space-3-5` = 14 px).

## Icons

- **No emojis as icons.** Icons come from [Lucide](https://lucide.dev) (`lucide-react`, ISC license), always through `src/renderer/src/components/Icon.tsx`:
  - `<Icon of={Camera} />` next to text: screen readers skip it (`aria-hidden`).
  - `<Icon of={X} label="Schliessen" />` alone: screen readers read the label.
- Size 20 px as the default, 14–18 px in small buttons and lists, stroke width 2.
- Add new icons to `Icon.tsx` (the export there is the list of all icons of the app).
- Emojis are allowed only as content. The profile pictures are drawn SVG animals (`src/shared/views/avatars.ts`); old emoji profile pictures are still shown. Gallery figures are our own (no characters from films, games or comics), 160×160 SVG in the style of the pictures Claude draws.

## App icon and Ibis

- The app icon is Ibis with a doctor's hat, reading a book. The picture is `resources/icon-source.png` (1024 px, generated). `resources/icon.svg` puts it on the macOS grid (824 px tile with rounded corners and a shadow). `resources/ibis-head.svg` cuts the head without the book out of it (a traced mask makes the background transparent).
- `zsh scripts/make-icon.sh` (needs `rsvg-convert` from `brew install librsvg`) makes `icon.png` (window and Dock) and `icon.icns` (packed app) from it, and in `src/renderer/src/assets/` the tile `app-icon.png` and the head `ibis-head.png`.
- In the app, `AppIcon` (sidebar, welcome) shows the tile and `Ibis` shows the head, both in `components/Pictures.tsx`. In dark mode the head gets a fine light edge (`--ibis-halo`), otherwise the dark hat disappears.
- To change the icon, replace `icon-source.png`, adjust the mask in `ibis-head.svg` if the drawing is different, and run `make-icon.sh`.

## Building blocks (`components/ui.styled.tsx` and neighbors)

| Building block | Look |
|---|---|
| `Button` | Main action: gradient, lifts 1 px on hover, presses down on click. `ghost`: border in the main color. `quiet`: no border, surface only on hover. At least 40 px high, `$small` 34 px. |
| `Sheet` | Card: `--card-radius` (22 px), fine border, `--card-shadow` |
| `Select` | Choice list instead of the browser's `<select>`: field like an input with a chevron on the right (gap `--input-chevron-gap`), list as a popover with a check mark at the chosen entry. Arrow keys, Enter, Escape and first letters. |
| `DatePicker` | Date field instead of the browser's date field: field with a calendar icon, month calendar as a popover (Monday first, today with a copper border, chosen day with a gradient, days before `min` locked). Arrow keys (open and days), Page Up/Down for months. `required` and `min` work like on a form field. |
| `Notice` | Hint with an icon on the left, in blue or copper (`$tone="warm"`) |
| `Pill` | small tag, tone: neutral, warn, good, bad, past |
| `StepCard` | Step of the plan as a compact row: icon tile, title, facts line, topics in a `Fold` («Darum geht es (n)», meaning "What it is about"); on the right start buttons, a round check mark «erledigt» (done) and a «…» menu (Auf Papier, Verschieben, Überspringen: on paper, move, skip). If the card gets narrow, the buttons slide below the text (container query) |
| `Fold` | Collapsible list with a fixed heading and a count («Was kommt dran (5)», meaning "What is coming up"), for the topics of a learning goal and a step |
| `Menu` | «…» menu for rare actions of a card, on the popover of Select and DatePicker, works with arrow keys |
| `NavLink` | Navigation: active page with a tinted surface and an accent bar on the left |
| `AvatarPicker` | Profile picture: big picture with a gradient ring, three tabs (Avatare, Ibis zeichnet, Foto: avatars, Ibis draws, photo). While Claude draws: paper with a drawing pen, changing text, slow bar; form and window stay locked until the picture is done. |
| `SettingsGroup` · `SettingRow` | Settings like in a settings window: a group with a title and a short line beside it, below it a card with rows (name and hint on the left, the control on the right, a divider in between). Narrower than `SETTING_ROW` (560 px, container query): the control slides below the name. `Segmented` picks one of a few (Kinder/Erwachsene, System/Hell/Dunkel: children/adults, system/light/dark) as a radio group with arrow keys. In `pages/parents/parents.styled.tsx`. |
| `IbisPanel` | Glass column. Ibis as a card, Levin's messages in the gradient, thinking dots animated |
| Subjects and topics (`pages/Subjects.tsx`) | Same building blocks as «Heute» (today) and «Lernplan» (learning plan): page head `PlanHead` (title, gray line, buttons on the right), subject and topic cards like a learning-goal card (`CardLink` = `GoalCardBox` to click on: icon in the subject color, `Pill`, `Bar`, facts line `Meta`), material as `SheetRow`, two columns like «Heute» (`TodayColumns`). Learning goals of a topic are the normal `GoalCard`. «Was drin ist» (what is inside) has one bar per keyword (weakest first, red under 60 %). |

- No browser controls for choosing and dates: always `Select` and `DatePicker` (`components/Popover.styled.tsx` shares field and popover, values through `--popover-*`, `--option-pad`, `--calendar-cell`). Browser controls look different on every system and take no tokens. The popover sits in the top layer (above a `<dialog>` too), is placed with CSS anchor positioning and flips above the field when there is no room.
- next-yak props that start with `$` (`$variant`, `$small`) only change the style and never reach the HTML.

## Motion and accessibility

- Transitions: `--dur-fast` (140 ms) for pressing and borders, `--dur` (220 ms) for surfaces; always with `--ease-out`.
- With «reduce motion» all transitions are almost zero, and the thinking dots only pulse.
- Focus with the keyboard: `--ring` (copper ring). Never remove it.
- Click areas at least `--hit` (44 px) in navigation and step cards.
- Contrast: `--muted` on `--sheet` at least 4.5:1, in light and dark.

## Checking

- Screenshots in the self-test: `IBIS_SMOKE=bild.png IBIS_THEME=light|dark IBIS_SMOKE_SIZE=1600x1000 IBIS_VIEW=plan npx electron .`
- Find hard-coded values: `node <skill ui-ux-pro-max>/design-system/scripts/validate-tokens.cjs --dir src/renderer/src`. Expected: no px or rem values; hex colors only in `avatars.ts` and `avatarDrawer.ts` (picture content).
