# Design system of Ibis Tutor

This document defines the visual language of the renderer: design tokens, icons, the app icon, the UI building blocks, motion and accessibility. Every UI change follows it; `AGENTS.md` ("UI") holds the binding rules in short form.

## Overview

The look is a calm notebook (fine dot grid), made modern:

- surfaces in layers with soft shadows;
- glass for the side columns;
- a gradient from ink blue to violet for the main action;
- a warm copper as the accent (exams, streaks, stars);
- a light and a dark theme.

| Section | Holds |
|---|---|
| [Tokens](#tokens) | The three token layers in `src/renderer/src/theme/tokens.css` and the rules for using them |
| [Icons](#icons) | Lucide icons through `Icon.tsx`; emojis only as content |
| [App icon and Ibis](#app-icon-and-ibis) | Source files and how the icon is generated |
| [Building blocks](#building-blocks) | The shared components and their look |
| [Motion and accessibility](#motion-and-accessibility) | Transitions, reduced motion, focus, hit areas, contrast |
| [Checking](#checking) | Screenshots and the token validator |

## Tokens

All tokens live in `src/renderer/src/theme/tokens.css`, in three layers.

| Layer | Purpose | Examples | When to change |
|---|---|---|---|
| **1. Primitives** | Raw values | `--slate-50 … --slate-950`, `--indigo-*`, `--violet-*`, `--copper-*`, `--green-*`, `--red-*`, `--space-1 … 7`, `--radius-sm … xl`, `--text-xs … xl`, `--ease-out`, `--dur`, `--hit` | Rarely |
| **2. Semantics** | What a value is for | `--paper` (background), `--sheet` (card), `--sheet-raised`, `--glass`, `--ink` (text), `--muted`, `--line`, `--blue` (main action), `--orange` (accent), `--good`, `--bad`, `--gradient`, `--ring` (focus), `--shadow-1/2/pop` | Light and dark swap this layer. Dark also overrides a few component tokens: button shadow, input border, active nav, Ibis halo. |
| **3. Components** | Values of one building block | `--btn-*`, `--card-*`, `--step-*`, `--input-*`, `--nav-*`, `--panel-*`, `--icon-*`; layout (`--sidebar-width`, `--panel-width`, `--content-max`, `--page-pad-x`); controls (`--control-h`, `--tile-size`, `--check-size`, `--bar-h` …); calendar and week chart (`--calendar-day-min`, `--chart-h` …) | When a building block should look different |

### Rules

1. Components use only tokens, never raw colours or values.
   - Exception: picture content, for example the colours of the avatar drawings (`src/shared/views/avatars.ts`, `avatarDrawer.ts`).
2. A new colour is added first as a primitive, then as a semantic token. Only then may components use it.
3. Subject colours (`subject.color`) are data; the palette is in `src/shared/views/subjectColors.ts`. They tint tiles and calendars through `color-mix(…)` with the surfaces.
4. Breakpoints live in `src/renderer/src/theme/breakpoints.ts` and are used as `@media (max-width: ${NARROW}px)`.
   - Why: CSS variables do not work in `@media` and `@container`.
5. Spacing goes in steps of 4 px, with in-between steps `--space-1-5` (6 px), `--space-2-5` (10 px) and `--space-3-5` (14 px).

| Breakpoint | Value | Used for |
|---|---|---|
| `NARROW` | 1100 | Media queries |
| `WIDE` | 1500 | Media queries |
| `STEP_ROW` | 600 | Container query of the step card |
| `SETTING_ROW` | 560 | Rows of the settings |
| `AGENTS_SPLIT` | 720 | Container query of the agent settings: list beside or above the details |

## Icons

- No emojis as icons. Icons come from [Lucide](https://lucide.dev) (`lucide-react`, ISC license), always through `src/renderer/src/components/Icon.tsx`.
- Add a new icon to `Icon.tsx`. Its export is the list of all icons of the app.
- Default size 20 px; 14–18 px in small buttons and lists; stroke width 2.

| Use | Code | Screen reader |
|---|---|---|
| Icon next to text | `<Icon of={Camera} />` | Skips it (`aria-hidden`) |
| Icon alone | `<Icon of={X} label="Schliessen" />` | Reads the label |

Emojis are allowed only as content:

- Profile pictures are drawn SVG animals (`src/shared/views/avatars.ts`); old emoji profile pictures are still shown.
- Gallery figures are our own (no characters from films, games or comics): 160×160 SVG in the style of the pictures Claude draws.

## App icon and Ibis

The app icon is Ibis with a doctor's hat, reading a book.

| File | Role |
|---|---|
| `resources/icon-source.png` | The source picture (1024 px, generated) |
| `resources/icon.svg` | Puts it on the macOS grid: 824 px tile with rounded corners and a shadow |
| `resources/ibis-head.svg` | Cuts out the head without the book; a traced mask makes the background transparent |
| `resources/icon.png` | Window and Dock icon (generated) |
| `resources/icon.icns` | Icon of the packed app (generated) |
| `src/renderer/src/assets/app-icon.png` | The tile, used in the app (generated) |
| `src/renderer/src/assets/ibis-head.png` | The head, used in the app (generated) |

- `zsh scripts/make-icon.sh` generates the four output files. It needs `rsvg-convert` (`brew install librsvg`).
- In the app, `AppIcon` (sidebar, welcome) shows the tile and `Ibis` shows the head; both live in `components/Pictures.tsx`.
- In dark mode the head gets a fine light edge (`--ibis-halo`). Why: otherwise the dark hat disappears.

To change the icon:

1. Replace `icon-source.png`.
2. Adjust the mask in `ibis-head.svg` if the drawing is different.
3. Run `make-icon.sh`.

## Building blocks

The shared components live in `components/ui.styled.tsx` and its neighbours.

| Building block | Look and behaviour |
|---|---|
| `Button` | Main action: gradient, lifts 1 px on hover, presses down on click. `ghost`: border in the main colour. `quiet`: no border, surface only on hover. At least 40 px high; `$small` 34 px. |
| `Sheet` | Card: `--card-radius` (22 px), fine border, `--card-shadow`. |
| `Select` | Replaces the browser's `<select>`. Field like an input with a chevron on the right (gap `--input-chevron-gap`); the list is a popover with a check mark at the chosen entry. Keys: arrows, Enter, Escape, first letters. |
| `DatePicker` | Replaces the browser's date field. Field with a calendar icon; a month calendar as a popover (Monday first, today with a copper border, the chosen day with a gradient, days before `min` locked). Keys: arrows (open and days), Page Up/Down for months. `required` and `min` work as on a form field. |
| `Bar` | Progress bar in the subject colour. With `started` it has a light part behind it (`--bar-light`). |
| `LearningState` | «2 von 18 sicher · 6 geübt» (2 of 18 secure, 6 practised) above a `Bar`: full colour for secure, light for practised. The text carries the meaning, the colour only supports it. |
| `Notice` | Hint with an icon on the left, in blue or copper (`$tone="warm"`). |
| `Pill` | Small tag; tones: neutral, warn, good, bad, past. |
| `StepCard` | A plan step as a compact row: icon tile, title, facts line, topics in a `Fold` («Darum geht es (n)», "What it is about"). On the right: start buttons, a round check mark «erledigt» (done) and a «…» menu (Auf Papier, Verschieben, Überspringen: on paper, move, skip). When space is tight, the topic path wraps inside the text column and the buttons wrap onto more lines in their column. Beside the buttons, the text column is at least `--step-text-min` wide; a longer word breaks. When the card gets narrow, the buttons slide below the text (container query). |
| `InboxCard` | One inbox job as a card like `StepCard`: accent stripe and icon tile in the subject colour, title, a meta line (subject › topic · date) and the status `Pill` with an icon top right, aligned with the title. The body holds the details; the actions (Freigeben, Verwerfen, Nochmals versuchen …) sit in a footer row. A job that needs attention is always open; a settled job (approved without open action, rejected) starts folded with a one-line summary and a chevron button. `InboxList` shows open jobs first and settled ones in a `Fold` «Erledigt (n)». In the parents' approvals every job is open. |
| `BatchFiles` | The files of an upload batch: a summary line («16 Dateien · 15 gelesen · 1 Problem») and a grid of small tiles (preview, name, state icon). More than `FILES_SHOWN_OPEN` files start folded unless a file is being read or has a problem. A file with a problem stays visible as a full row with «Neu hochladen» and «Aus dem Material nehmen». |
| `Fold` | Collapsible list with a fixed heading and a count («Was kommt dran (5)», "What is coming up"), for the topics of an exam and of a step. |
| `Menu` | «…» menu for rare actions of a card, on the popover of `Select` and `DatePicker`; works with arrow keys. |
| `NavLink` | Navigation: the active page has a tinted surface and an accent bar on the left. |
| `AvatarPicker` | Profile picture: big picture with a gradient ring and three tabs (Avatare, Ibis zeichnet, Foto: avatars, Ibis draws, photo). While Claude draws: paper with a drawing pen, changing text, a slow bar; form and window stay locked until the picture is done. |
| `SettingsGroup` · `SettingRow` | Settings as in a settings window: a group with a title and a short line beside it, below it a card with rows (name and hint on the left, the control on the right, a divider in between). Narrower than `SETTING_ROW` (560 px, container query), the control slides below the name. `Segmented` picks one of a few options (Kinder/Erwachsene, System/Hell/Dunkel: children/adults, system/light/dark) as a radio group with arrow keys. Lives in `pages/parents/parents.styled.tsx`. |
| `AgentsSetting` | Agent settings as a list with details. The list (`--agent-list-w`) shows position, name, version, state and a switch per agent; the buttons below it move the selected agent. The details show only the selected agent: Status, Einrichtung, Modell und Aufwand (status, setup, model and effort). Narrower than `AGENTS_SPLIT` (720 px, container query), the list sits above the details. The details of the other agents stay mounted but hidden, so a running test call or a typed code is not lost. Lives in `pages/parents/`. |
| `SpeakButton` | Round button (`--hit`) with a speaker, next to a foreign text, never inside another button. While it reads, it is filled and stops on a click. Without a voice it is muted, and a click says why. Nothing shows for texts in the app's language or without a language. |
| `ListenPanel` | Box of a listening task: «Anhören» and «Langsamer», while it reads «Stopp», the plays left in a practice test, after the end the text with a `SpeakButton` per line. |
| `AnswerField` | Input of an answer with the button «Prüfen» and, for a word, the keys of its language: `LetterBar` for special characters, `ScreenKeyboard` for another script. A key writes at the cursor and the focus stays in the field. The keys are one stop for Tab; the arrow keys move between them. |
| `LanguageFacts` | What a subject knows about a language: label above text, as many columns as fit (`--fact-min`). |
| `IbisPanel` | Glass column. Ibis as a card, Levin's messages in the gradient, animated thinking dots. |
| Subjects and topics (`pages/Subjects.tsx`) | The same building blocks as «Heute» (today) and «Lernplan» (plan): page head `PlanHead` (title, grey line, buttons on the right); subject and topic cards like an exam card (`CardLink` = `GoalCardBox` to click on: icon in the subject colour, `Pill`, `Bar`, facts line `Meta`); material as `SheetRow`; two columns as in «Heute» (`TodayColumns`). The exams of a topic are the normal `GoalCard`. «Was drin ist» (what is inside) has one bar per keyword, weakest first, red under 60 %. |

### Rules for building blocks

- Never use browser controls for choices and dates; always use `Select` and `DatePicker`.
  - Why: browser controls look different on every system and take no tokens.
  - `components/Popover.styled.tsx` shares field and popover between them; values come from `--popover-*`, `--option-pad` and `--calendar-cell`.
  - The popover sits in the top layer (also above a `<dialog>`), is placed with CSS anchor positioning, and flips above the field when there is no room.
- next-yak props that start with `$` (`$variant`, `$small`) only change the style and never reach the HTML.

## Motion and accessibility

| Topic | Rule |
|---|---|
| Transitions | `--dur-fast` (140 ms) for pressing and borders, `--dur` (220 ms) for surfaces; always with `--ease-out`. |
| Reduced motion | With «reduce motion» all transitions are almost zero, and the thinking dots only pulse. |
| Keyboard focus | `--ring` (copper ring). Never remove it. |
| Hit areas | At least `--hit` (44 px) in navigation and step cards. |
| Contrast | `--muted` on `--sheet` at least 4.5:1, in light and dark. |

## Checking

- Screenshots in the self-test: `IBIS_SMOKE=bild.png IBIS_THEME=light|dark IBIS_SMOKE_SIZE=1600x1000 IBIS_VIEW=plan npx electron .`
- Hard-coded values: `node <skill ui-ux-pro-max>/design-system/scripts/validate-tokens.cjs --dir src/renderer/src`.
  - Expected: no px or rem values; hex colours only in `avatars.ts` and `avatarDrawer.ts` (picture content).
