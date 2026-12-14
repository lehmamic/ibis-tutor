---
name: representations
description: Rebuilds figures from worksheets and textbooks for Ibis Tutor as data in its representation language (number lines, rulers with arrows, number pyramids, clocks, grids, fraction pictures, geometry, formulas), so the app draws them exactly like the original and checks the answers the kid gives inside the figure. Use it whenever a task from material needs a picture, whenever an exercise has a number line, scale, table of cells, clock, diagram or shape, whenever you write a `representation` for a task or a variant, whenever you want to explain an idea with a picture (`show_model`), and instead of drawing any SVG.
---

# Representations for Ibis Tutor

A child gets confused when an exercise looks different from the one in school. So a figure in Ibis is not a sketch: it is a **template** (Vorlage) written in a small, safe language, plus **values** for its params. The app draws the template exactly, prints it at its real size in mm, and checks the answers from the template's rules. The app knows only the blocks, never a type like "number line", so any new kind of figure is just a new template.

There is no free SVG, HTML or code. A template that uses an unknown block, markup in a text or a function that does not exist is refused, and the task is dropped.

## How to build one

1. **Measure the original first.** Before writing anything, read the photo and write down what makes the figure: range and start/end, the value of one small tick, which ticks are longer, where numbers stand, how many arrows, where the answers go, what is printed as an example. The negative example this skill exists for: a ruler copied "about right" with a much coarser division than in the book. Same division, same labels, same arrows as in the original.
2. **Choose params for what changes between tasks**, and compute everything else with `let`. A variant changes only the values, so a good template makes a new exercise from new numbers without touching the drawing.
3. **Write the drawing from few general blocks.** `ticks` for every scale, `repeat` and `group` for anything that repeats (cells, clock marks, arrows), `if` for parts that only some values show. If a figure seems to need a new kind of block, it almost always is a `group` with `repeat`.
4. **Put the answers into the figure** with answer blocks (`input`, `point`, `pointer`, `regions`, `segment`). Each answer is an expression over the params, so the app computes and checks it. Give every answer a `label` the kid understands ("Pfeil 2", "Stundenzeiger"), because hints name it.
5. **Check the values with `ibis:solve-math-rigorously`**: compute every answer of the example values yourself and compare with what your expressions give.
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

## Where it goes

In a task, `representation` holds `{ "template": {…}, "values": {…} }`:

- With answer blocks, the task's kind becomes `representation`, its solutions are computed by the app, and the kid answers in the figure. Leave `solutions` out.
- Without answer blocks, the figure only shows something, and the task keeps its kind (`number`, `word`, `choice`) with its own `solutions`.

**A model is not a task.** The figure of a task belongs to the task and the kid may answer in it. A model (`show_model` in a practice) only explains: it has no answer blocks, the app refuses it otherwise, and it shows the idea with **other numbers** than the open task. A picture of the open task's own numbers is its solution. Choose the figure by the idea: jumps and order → number line, multiplication → dot array, fractions → strips, digits and decimals → place value table. A model needs its own check too: count the parts and read the numbers once more before you show it.

For a variant (`show_variant` or a worksheet variant), keep the base task's template and send only new `values`.

## Language for the kid

Texts in the figure and labels are German, Swiss spelling (ss), decimal point as in the textbook. Never copy names or other private details from a notebook into a template.
