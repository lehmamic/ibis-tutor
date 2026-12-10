# ADR-007: ESLint checks, Prettier formats, one class per file

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

Up to now only `tsc` and the architecture tests checked the code. There was no linter and no formatter:

- The style drifted: double quotes, imports in no order, lines of over 180 characters (for example the constructor in `UnitOfWorkBehavior.ts`).
- Mistakes the compiler lets through stayed unseen: a promise nobody waits for loses its error (about 60 places, most of them in the window), unused imports and variables piled up.
- "One class per file" held in `src/main`, but only by chance. Nothing stopped a second class, or a file named after something else.
- Agents write much of the code. They keep to rules a tool checks, not to rules people remember (as in [ADR-001](001-clean-architecture.md)).

The rules that need types (`no-floating-promises`, `no-misused-promises`) exist only in typescript-eslint. oxlint is faster, but its typed rules were not an option here. typescript-eslint reads the types through the TypeScript API. TypeScript 7, the Go version the project builds with, has no such API yet, and typescript-eslint supports TypeScript up to 6.0 only.

## Decision

We check and format the code with two tools, each with its own job:

- **Prettier formats** every code and config file: single quotes (`singleQuote: true`), commas at the end wherever they are allowed (`trailingComma: "all"`, Prettier's default, written down anyway), 120 characters per line (`.prettierrc.json`). Markdown, vendored skills, the prototype and reference pages and the test fixtures stay as they are (`.prettierignore`). `npm run format` writes, `npm run format:check` checks.
- **ESLint checks** `src/`, `test/`, `scripts/` and the config files with typescript-eslint, also with the typed rules (`eslint.config.js`). `eslint-config-prettier` comes last, so ESLint never argues with Prettier about layout. Among the rules:
  - `max-classes-per-file: 1` for the app code (tests and `test/fakes` may keep small helper classes together);
  - no unused variables or imports (a name that starts with `_` may stay unused);
  - `no-floating-promises` and `no-misused-promises`: a promise is awaited, or `void` in front says "fire and forget" on purpose. React event handlers may be `async` (`checksVoidReturn.attributes: false`);
  - the React hooks rules (`rules-of-hooks`, `exhaustive-deps`) in the window. An effect that runs on purpose only for some values says why, in an `eslint-disable-next-line … -- <why>` above its dependency list;
  - imports sorted by `eslint-plugin-simple-import-sort` in groups with a blank line between: `node:`, packages, then our own relative files. `npm run lint:fix` sorts them.
- **TypeScript 6 for ESLint, TypeScript 7 for the type check.** The package `typescript` is 6.0 (for typescript-eslint and the editor); `typescript-7` is TypeScript 7 under another name, and `npm run typecheck` runs it. When typescript-eslint supports TypeScript 7, `typescript` becomes 7 again and `typescript-7` goes away.
- **The file layout** of `src/main`, checked by ESLint and by `test/architecture.test.ts` ("a file with a class is named like the class"):
  - one class per file, and the file is named like the class (`IbisHost.ts` holds `IbisHost`);
  - one use case per file: a command or a query with its handler, the file named after the use case (`AddGoal.ts` holds `AddGoalCommand` and `AddGoalCommandHandler`, ADR-001);
  - the data types of an aggregate are collected per area: its domain events in `domain/<area>/events.ts`, its saved shapes and other types in `domain/<area>/types.ts`. They do not get a file each.
- CI runs `lint` and `format:check` next to `typecheck` and `test`. The one commit that formatted everything is listed in `.git-blame-ignore-revs`, so `git blame` shows who really wrote a line.

## Consequences

- One style everywhere. Nobody discusses quotes or line breaks; reviews look at what the code does.
- A lost promise, an unused import or a second class fails the build instead of slipping in.
- Two TypeScript versions are installed. In rare cases they could see a type differently; the type check (TypeScript 7) decides. This goes away with the next typescript-eslint release that supports TypeScript 7.
- The typed rules make `npm run lint` take about 10 seconds.
- A check that reads the source text line by line must not depend on layout: Prettier may break any line. The unit of work check now looks for its comment above the whole statement.
- The formatting commit must reach `main` with its own hash, so this pull request is merged with a merge commit, not squashed. Otherwise `.git-blame-ignore-revs` must name the squashed commit.
- Before every commit: `npm run lint` and `npm run format` (see `AGENTS.md`).
