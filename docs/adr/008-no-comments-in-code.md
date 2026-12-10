# ADR-008: No comments in code, only "why" comments

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

The code base had over 3000 comments: a header in nearly every file ("X.ts – does Y"), JSDoc that repeated the signature, section dividers and lines that narrated the code. Most of them said *what* or *how* the code does something.

- Comments drift. The code changes, the comment stays, and nothing checks it. A stale comment is worse than none: it says something the code no longer does.
- Agents write and read most of the code. They take a comment as true and follow it, even when the code says otherwise. Two sources for the same fact confuse them.
- What a comment explains can usually be said by the code itself: a function, variable or parameter with a clear name, a small extracted function, a named constant.
- Some things the code cannot say: why a workaround exists, why an order matters, why a check is stricter than it looks. Without that reason the next person "fixes" the code and breaks it.

## Decision

We write no comments in code. The code says what and how through clear names.

- A comment is allowed only to explain **why** something is done that is really hard to understand from the code. It starts with `Why` (`// Why: …`, `// Why no UnitOfWork: …`, `/* Why: … */`, `{/* Why: … */}`). Up to two whole-line `//` comments directly below it belong to it; a longer why belongs in `docs/`.
- Tool directives stay: `eslint-disable… -- <reason>`, `@ts-…`, `prettier-ignore`, `/// <reference …>`.
- When a what/how comment seems needed, we improve the code instead: rename, extract a function or a constant.
- Knowledge about how a part works as a whole (not a single line) goes into `docs/` or `README.md`, not into a file header.
- The architecture test "the code has no comments apart from why comments and tool directives" (`checkComments` in `test/architecture/conventions.ts`) checks every `.ts` and `.tsx` file in `src/`, `test/` and `scripts/`, apart from `test/fixtures/`. It uses the same scanner as the layer rules, so `//` inside strings, regular expressions and template literals is not taken for a comment.
- Out of scope: Markdown (prose), the vendored skills in `.agents/` and the skill texts in `claude-plugin/skills/`, and text inside strings (prompts, generated scripts). Config files (YAML, shell, CSS, HTML) follow the same rule, but no test checks them.

## Consequences

- One source of truth per fact: the code. Agents are no longer misled by stale comments.
- Names carry more weight; a review asks "does the name say it?" instead of "is there a comment?".
- The few comments left stand out and are read: each one is a warning that the code is not what it seems.
- Some context that lived in file headers is gone. What still mattered moved into `docs/`; the rest can be read from the code and from `git log`.
- CSS comments inside `styled` template literals and comments in config files are not checked by the test; reviews watch them.
- The convention for skipping the unit of work changes with it: the comment above `unitOfWork: false` now starts with `// Why no UnitOfWork:`.
