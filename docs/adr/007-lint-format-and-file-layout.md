# ADR-007: Format with Prettier, check with ESLint, one class per file

## Status

Accepted

## Context

Only `tsc` and the architecture tests checked the code. The style drifted (double quotes, imports in no order, lines of over 180 characters). Mistakes the compiler lets through stayed unseen: a promise nobody waits for loses its error (about 60 places), and unused imports and variables piled up. "One class per file" held in `src/main` only by chance. Agents keep to rules a tool checks, not to rules people remember (as in [ADR-001](001-clean-architecture.md)).

The rules that need types (`no-floating-promises`, `no-misused-promises`) exist only in typescript-eslint. oxlint is faster, but its typed rules were not an option. typescript-eslint reads types through the TypeScript API, which TypeScript 7, the version the project builds with, does not offer yet.

## Decision

We will format all code with Prettier and check it with ESLint and typescript-eslint, including the typed rules, and keep one class per file named like the class and one use case per file. Until typescript-eslint supports TypeScript 7, ESLint reads types through TypeScript 6 and the type check runs TypeScript 7.

## Consequences

- One style everywhere. Reviews look at what the code does, not at quotes or line breaks.
- A lost promise, an unused import or a second class fails the build instead of slipping in.
- Two TypeScript versions are installed and could rarely see a type differently; the type check (TypeScript 7) decides. This goes away with typescript-eslint support for TypeScript 7.
- The typed rules make `npm run lint` take about 10 seconds.
- Checks that read source text line by line must not depend on layout, because Prettier may break any line.
- The settings are in `.prettierrc.json`, `.prettierignore` and `eslint.config.js`; the file layout rules are in [docs/architecture.md](../architecture.md#architecture-rules). The commit that formatted everything is in `.git-blame-ignore-revs`.
