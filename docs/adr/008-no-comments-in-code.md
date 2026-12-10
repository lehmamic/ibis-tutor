# ADR-008: Write no comments in code, only "why" comments

## Status

Accepted

## Context

The code base had over 3000 comments: a header in nearly every file, JSDoc that repeated the signature, section dividers and lines that narrated the code. Most of them said what or how the code does something. Comments drift: the code changes, the comment stays, and nothing checks it. Agents write and read most of the code and take a comment as true, even when the code says otherwise.

What a comment explains can usually be said by the code itself, through clear names, small extracted functions and named constants. Some things the code cannot say: why a workaround exists, why an order matters, why a check is stricter than it looks. Without that reason the next person "fixes" the code and breaks it.

## Decision

We will write no comments in code apart from tool directives and comments that start with `Why` and explain something really hard to understand. Knowledge about how a whole part works goes into `docs/`.

## Consequences

- One source of truth per fact: the code. Agents are no longer misled by stale comments.
- Names carry more weight; a review asks "does the name say it?" instead of "is there a comment?".
- The few comments left stand out: each one warns that the code is not what it seems.
- Some context from file headers is gone. What still mattered moved into `docs/`; the rest is in the code and in `git log`.
- An architecture test checks `src/`, `test/` and `scripts/` (see [docs/architecture.md](../architecture.md#architecture-rules)). Comments in CSS inside `styled` blocks and in config files are not checked; reviews watch them.
