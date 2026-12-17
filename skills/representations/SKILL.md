---
name: representations
description: Rebuilds figures from worksheets and textbooks for Ibis Tutor as data in its representation language (number lines, rulers with arrows, number pyramids, clocks, grids, fraction pictures, geometry, formulas), so the app draws them exactly like the original and checks the answers the kid gives inside the figure. Use it whenever a task from material needs a picture, whenever an exercise has a number line, scale, table of cells, clock, diagram or shape, whenever you write a `representation` for a task or a variant, whenever you want to explain an idea with a picture (`show_model`), and instead of drawing any SVG. Also use it in every material job that has the tools `find_representations` and `draw_representation` (search the shared template library, reuse or build, compare with the photo) and in every revision job after «sieht anders aus als in der Schule».
---

# Representations for Ibis Tutor

A child gets confused when an exercise looks different from the one in school. So a figure in Ibis is not a sketch: it is a **template** (Vorlage) written in a small, safe language, plus **values** for its params. The app draws the template exactly, prints it at its real size in mm, and checks the answers from the template's rules. The app knows only the blocks, never a type like "number line", so any new kind of figure is just a new template.

There is no free SVG, HTML or code. A template that uses an unknown block, markup in a text or a function that does not exist is refused, and the task is dropped.

## How to build one

1. **Measure the original first.** Before writing anything, read the photo and write down what makes the figure: range and start/end, the value of one small tick, which ticks are longer, where numbers stand, how many arrows, where the answers go, what is printed as an example. The negative example this skill exists for: a ruler copied "about right" with a much coarser division than in the book. Same division, same labels, same arrows as in the original.
2. **Choose params for what changes between tasks**, and compute everything else with `let`. A variant changes only the values, so a good template makes a new exercise from new numbers without touching the drawing.
3. **Write the drawing from few general blocks.** `ticks` for every scale, `repeat` and `group` for anything that repeats (cells, clock marks, arrows), `if` for parts that only some values show. If a figure seems to need a new kind of block, it almost always is a `group` with `repeat`.
4. **Put the answers into the figure** with answer blocks (`input`, `point`, `pointer`, `regions`, `segment`). Each answer is an expression over the params, so the app computes and checks it. Give every answer a `label` the kid understands ("Pfeil 2", "Stundenzeiger"), because hints name it.
5. **Check the values with the skill `solve-math-rigorously`**: compute every answer of the example values yourself and compare with what your expressions give.
6. **Write `alt`**: one or two plain German sentences that describe the figure for someone who cannot see it.

The full language (blocks, fields, expressions, limits) is in [`references/language.md`](references/language.md). Read it before writing your first template in a conversation.

Tested templates are in `references/examples/`; copy and adapt them rather than starting empty:

| File | Pattern |
| --- | --- |
| `number-line.json` | ruler with ticks, longer ticks, numbers, arrows from above, answer boxes, a printed example |
| `number-pyramid.json` | cells from nested `repeat`, answers with `sum` and `choose` |
| `clock.json` | 60 marks by `repeat` with `rotate`, hands from angles, read mode with inputs, set mode with `pointer` |
| `number-line-model.json` | model: number line with a jump from one number to another |
| `dot-array.json` | model: rows of dots, two colours to split a multiplication (6 · 7 as 6 · 5 and 6 · 2) |
| `fraction-strips.json` | model: up to five strips of equal length, to compare or expand fractions |
| `place-value-table.json` | model: one to four numbers in columns from HT to t, the decimal point as a thick line |

## The library: search before you build

In a material job you get two tools. They make the app learn from every sheet: a template that is approved once serves every kid of the installation, and every task keeps the exercise cut from the photo next to it.

| Tool | What it does |
| --- | --- |
| `find_representations` | Searches the library of approved templates by words (kind of figure, what it shows, terms of the textbook). Returns up to 5 with `id`, `version`, `name`, `description`, `keywords` and the template. |
| `draw_representation` | Draws a template with values as a PNG. With `original` it also returns the exercise cut from the photo, so you see both side by side. At most 3 drawings per template in one job. |

Work in this order for every figure:

1. **Search.** Call `find_representations` with 2–5 words for the figure (for example `Zahlenstrahl`, `Pfeile`, `Dezimalzahlen`). Search once per kind of figure, not once per task.
2. **Reuse what fits.** A template fits when its drawing matches the exercise on the page after you set the values: same division, same labels, same layout. Then write `"representation": { "use": { "id": "rt-…", "version": 2 }, "values": { … } }` and nothing else in `representation`. The app puts the approved template in; you send no `template`.
3. **Build only when nothing fits.** Follow «How to build one» and mark the template as new: `"representation": { "template": { … }, "values": { … }, "new": { "description": "…", "keywords": ["…"] } }`. `description` is one German sentence on what the figure shows and when it fits; `keywords` are 3–8 search words, with the terms of the textbook. When a found template almost fits, build the corrected one and add its `id` to `new` (`"new": { "id": "rt-…", … }`): it becomes the next version of that template, not a second template.
4. **Draw and compare.** Call `draw_representation` with the template, the values of one real task and `original: { "file": "…", "box": { "x": …, "y": …, "w": …, "h": … } }`. `file` is the material file name as in the prompt but without the folder (`1712-2~seite.jpg`, not `material/1712-2~seite.jpg`); the box is the exercise on that page in fractions of width and height (0 to 1, at most 0.6 high). Compare the two pictures with the fidelity checklist below, correct the template, and draw again. Stop after at most three rounds and answer with your best version. A reused template needs no drawing unless the values change what it shows.
5. **Give every task from a photo its `original`.** Put `"original": { "file": "…", "box": { … } }` on the task itself, also on tasks without a figure. The app cuts that part of the page and shows it to the kid «aus dem Heft». When no template fits and none works after three rounds, leave `representation` out: the task keeps its crop as the figure.

**The box covers only the exercise.** Never the head of the sheet (name, class, date) and never the whole page: the crop goes into a library all families of the installation share. A box higher than 0.6 or smaller than 0.03 is refused.

The new template waits for the parents once; they see the crop and your replica side by side. After that, every job reuses it without asking.

## Fidelity checklist

Go through it for every drawing you compare with the original. Each point is a real way a figure looked different from school.

| Point | Same as in the original? |
| --- | --- |
| Division | Value of one small step, number of steps, where the longer marks are, start and end. |
| Labels | Which marks carry numbers, which numbers are printed as examples, units. |
| Scale | Proportions: width to height, spacing of cells, size of a part compared with the whole. |
| Layout | Direction (left to right, bottom to top), position of the arrows and answer fields, what stands above or below. |
| Names | Words and signs as the textbook writes them (`HT`, `Z`, `E`, decimal point, `·` for times, «Zehntel»). |

A difference in colour or line thickness does not matter. A difference in any of the five points does.

## Revise after feedback

A revision job starts when the kid or the parents pressed «sieht anders aus als in der Schule» on a task. You get the task (question, template, values), the crop of the exercise if the task has one, the feedback photo if they took one, and the pages the task came from.

1. **Find the difference.** Look at the crop and the photo first, then at the template. Name the points of the fidelity checklist that differ before you change anything.
2. **Change only what differs.** Keep the params, so the kid's other tasks with this template still work with their values.
3. **Draw and compare.** `draw_representation` with `original`: a page or the photo with its box, or the stored crop of the task as `{ "file": "originals/<name>" }` without a box (the name stands in the prompt). At most three rounds.
4. **Answer with JSON only:** `{ "template": { … }, "values": { … }, "description": "…", "keywords": ["…"], "summary": "…" }`. `values` are the task's values when they still fit; `summary` is one German sentence for the parents on what changed. The answer becomes the next version of the template and waits for the parents.

## Where it goes

In a task, `representation` holds `{ "template": {…}, "values": {…} }`:

- With answer blocks, the task's kind becomes `representation`, its solutions are computed by the app, and the kid answers in the figure. Leave `solutions` out.
- Without answer blocks, the figure only shows something, and the task keeps its kind (`number`, `word`, `choice`) with its own `solutions`.

**A model is not a task.** The figure of a task belongs to the task and the kid may answer in it. A model (`show_model` in a practice) only explains: it has no answer blocks, the app refuses it otherwise, and it shows the idea with **other numbers** than the open task. A picture of the open task's own numbers is its solution. Choose the figure by the idea: jumps and order → number line, multiplication → dot array, fractions → strips, digits and decimals → place value table. A model needs its own check too: count the parts and read the numbers once more before you show it.

For a variant (`show_variant` or a worksheet variant), keep the base task's template and send only new `values`.

## Language for the kid

Texts in the figure and labels are German, Swiss spelling (ss), decimal point as in the textbook. Never copy names or other private details from a notebook into a template.
