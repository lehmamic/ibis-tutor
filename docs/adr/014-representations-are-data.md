# ADR-014: Representations are data in a restricted language, no types in code and no free SVG

## Status

Accepted

## Context

Much school material lives in figures: number lines, rulers with arrows, number pyramids, clocks, grids, formulas. A child gets confused when an exercise looks different from the one in school. Until now a task held at most one `graphic` with free SVG that Claude drew by hand. Scale and ticks were estimated (a ruler came out with a much coarser division than the book), the figure was only decoration next to a typed answer, and variants lost it.

Nobody knows which figures will come next, neither for this child next year nor for other children. A catalogue of figure types in code would need a release for every new one. Free SVG from Claude is flexible but cannot be checked for exactness, cannot hold answers and has to be filtered as untrusted markup.

## Decision

We will describe every figure as a template in a small fixed language of safe blocks (drawing blocks, answer blocks, typed params with computed values and restricted arithmetic expressions) that the domain checks and resolves to exact primitives. The app knows only the blocks, never a figure type, and draws, prints and checks the answers from that one description.

## Consequences

- A new kind of figure is a new template that Claude writes at runtime; it needs no code. The three pattern templates (number line, number pyramid, clock) live with the skill `ibis:representations`, not in the app.
- Claude can no longer bring markup into the app: unknown blocks, markup in texts and anything beyond the expression functions are refused in the domain. Free SVG from Claude is no longer accepted; tasks saved with a `graphic` keep showing it as a fallback.
- Answers inside a figure are checked in the main process from the template's rules, like every other task (ADR-002), and a variant keeps the template and changes only the values.
- The renderer and the printed worksheet draw the same resolved primitives; the print keeps the size in mm, so the scale of the original holds.
- Formulas use KaTeX with MathML output (pure JavaScript, in line with [ADR-004](004-no-rust-for-now.md)).
- The language is a contract with Claude. Adding a block is a code change with tests and a change to the skill; when a figure seems to need one, a `group` with `repeat` is tried first.
