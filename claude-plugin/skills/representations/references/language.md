# The representation language

The schema of a template, as the app checks it (`src/main/domain/representations/`).

## Contents

1. Template
2. Values and params
3. Expressions and texts
4. Coordinates and styles
5. Drawing blocks
6. Answer blocks
7. Repeat and if
8. Limits

## 1. Template

```json
{
  "name": "Zahlenstrahl mit Pfeilen",
  "size": [180, 52],
  "alt": "Zahlenstrahl von {start} bis {end} …",
  "params": { "start": { "type": "number", "min": 0, "max": 100, "step": 0.1 } },
  "let": { "n": "round((end - start) / tick)" },
  "draw": [ … ],
  "answers": [ … ]
}
```

| Field | Meaning |
| --- | --- |
| `name` | Short German name of the template, at most 60 characters. |
| `size` | `[width, height]` in mm, each 10 to 400. The figure prints at exactly this size. |
| `alt` | Text for someone who cannot see the figure. Texts may use `{expression}`. |
| `params` | Typed inputs of the template. |
| `let` | Computed values, `name: expression`, in order; each may use params and earlier lets. |
| `draw` | Drawing blocks, drawn in order (later on top). |
| `answers` | Answer blocks (optional). |

## 2. Values and params

| Param | Fields | Value |
| --- | --- | --- |
| `number` | `min`, `max`, optional `step` (value = min + a multiple of step) | a number |
| `numbers` | `min`, `max`, optional `step`, `count: [fewest, most]` (at most 30) | a list of numbers |
| `text` | `max` (length), optional `options` | a text without `<` or `>` |

Every param needs a value, and no other values are allowed. A task stores `{ "template": …, "values": { "start": 0.7, "marks": [1.5, 2.7] } }`.

## 3. Expressions and texts

Anywhere a number is expected you can write a number or an expression in a string: `"x0 + (marks[k] - start) / tick * dx"`.

- Numbers, names (params, lets, loop names), `'text in single quotes'`.
- `+ - * / % ^` (`%` is always positive, `^` is power and binds tighter than a minus sign: `-2^2` is −4), `( )`, `list[i]`.
- `< <= > >= == !=` give 1 or 0 (numbers compare with a tiny tolerance), `&& || !`, `condition ? a : b`.
- Functions: `min max abs round(x, digits) floor ceil sqrt sin(deg) cos(deg) len(list) letter(i)` (0 → A), `fixed(x, digits)` (text with fixed decimals), `choose(n, k)`, `gcd(a, b)`, `pi`.
- `sum(j, from, to, expression)` adds the expression for j = from … to (at most 200 steps).

Nothing else exists: no properties, no other functions, no loops beyond `sum` and `repeat`.

Texts (`alt`, `text`, `labels.text`, `id`, `label`, `solution`, word answers) are plain text with `{expression}` parts. Numbers print without float noise and with a decimal point: `{0.1 + 0.2}` → `0.3`. `<` and `>` are not allowed in texts.

## 4. Coordinates and styles

- Units are mm. The origin is top left, x grows to the right, y grows **down**.
- A point is `[x, y]`; each part is a number or an expression.
- Angles are degrees, 0 is up (12 o'clock), positive turns clockwise.
- Styles (on lines and shapes): `stroke` and `fill` from `ink`, `muted`, `accent`, `mark`, `paper`, `soft`, `none`; `width` in mm (default 0.35); `dash: true`.
- Text sizes are in mm (default 4; tick labels 3.5).

## 5. Drawing blocks

Every block may have `if` and `repeat` (section 7).

| Block | Fields |
| --- | --- |
| `line` | `from`, `to`, optional `heads`: `start`, `end`, `both` |
| `arrow` | like `line`, `heads` defaults to `end` |
| `ticks` | `from`, `to`, `count` (spaces; ticks = count + 1), `length`, optional `side` (`both` default, `left` = above a rightward line, `right` = below), `skip`, `labels: { text, if, offset, size }` |
| `circle` | `center`, `r` |
| `arc` | `center`, `r`, `start`, `end` (degrees, at most 720 apart) — or `from`, `to`, `bend` (height of the bow; positive bows up for a left-to-right arc). Optional `heads`. |
| `rect` | `at` (top left), `size: [w, h]` |
| `polygon` | `points` (2 to 60), optional `open: true` for a polyline |
| `grid` | `at` (top left), `cols`, `rows`, `cell` (mm); `axes: true` draws a coordinate system with numbers |
| `text` | `at` (baseline point), `text`, optional `size`, `anchor` (`start`, `middle` default, `end`), `bold`, `color` |
| `formula` | `at` (centre), `tex` (LaTeX maths, rendered by KaTeX), optional `size`. Braces in `tex` are TeX; put values in with `#{expression}`, e.g. `\\frac{#{a}}{#{b}}` (backslashes doubled in JSON). Write `\\lt` and `\\gt` instead of `<` and `>`. |
| `group` | `items`, optional `at` (moves the group), `rotate` (degrees around `at`), `scale` |

Inside `ticks`, the expressions of `length`, `skip` and `labels` know `i` (0 … count) and `n` (count). Ticks stand at exactly equal spaces between `from` and `to`: put `from` and `to` on the values the scale starts and ends with and let `count` be the number of smallest steps.

## 6. Answer blocks

Each answer has `type`, `id` (letters, digits, `-`, `_`; may use `{k}` in a repeat), optional `label` (shown in hints, default the id), optional `solution` (text shown after the task, default "label = value"), and `answer`.

| Answer | Fields | `answer` | The kid … |
| --- | --- | --- | --- |
| `input` | `at` (centre of the box, 7 mm high), `width` (default 14), `kind`: `number`, `fraction`, `word` | number expression; for `word` a text, alternatives with `\|` | types into a box in the figure |
| `point` on a line | `line: { from, to, min, max }`, `snap` | value expression, must be a snap point | places a point on the line |
| `point` on a grid | `grid: { at, cols, rows, cell }` | `[x, y]` in grid units, origin bottom left, y up | places a point on a grid point |
| `pointer` | `center`, `length`, `snap` (degrees), optional `tolerance`, `start` | angle expression | turns a hand |
| `regions` | `shapes`: `{ points }`, `{ rect: { at, size } }` or `{ sector: { center, r, start, end } }`, each with optional `repeat` and `if` | `{ "ids": [0, 2] }` (exactly these, counted from 0) or `{ "count": 3 }` (any 3) | colours areas |
| `segment` | `grid: { at, cols, rows, cell }` | `{ "from": [x, y], "to": [x, y] }` or `{ "length": 5 }` | draws a segment between grid points |

The app refuses an answer nobody can reach (a value between two snap points, a grid point outside the grid). Number answers accept `0.5`, `0,5` and `.5`; fraction answers accept equal fractions (`6/8` for `3/4`); word answers are checked like other word tasks.

On paper, `input` prints as an empty box, `regions` as empty shapes and grids as dots; hands and points are drawn by the kid.

## 7. Repeat and if

- `if: "expression"` draws the block (or makes the answer) only when the expression is not 0.
- `repeat: { "count": n, "as": "k", "step": [dx, dy], "rotate": deg }` repeats a block; the name (default `k`) counts 0 … n−1. `step` moves each copy by k × step, `rotate` turns each copy by k × rotate around the origin of the surrounding group.
- Nested loops: `repeat: [{ "count": "rows", "as": "r" }, { "count": "rows - r", "as": "c" }]`; a later count may use earlier names.

## 8. Limits

| What | Limit |
| --- | --- |
| Blocks in a template | 300 |
| Groups inside groups | 4 |
| Answers | 30 blocks, 60 fields after repeats |
| Params, lets | 20, 30 |
| A loop | 200 copies; all repeats together 5000 |
| Drawn parts | 4000 |
| Expression | 300 characters |
| Text | 400 characters |
