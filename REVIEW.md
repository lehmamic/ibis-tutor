# Review instructions

These rules are only for code reviews (GitHub Code Review and `/code-review`). The project rules themselves live in `AGENTS.md`, the ADRs in `docs/adr/`, `docs/architecture.md` and `docs/design-system.md`. Point to them instead of repeating them. Spend the review on what CI cannot see.

## Important: report as bug or risk

Data folder (`AGENTS.md`, "Data folder"; `docs/architecture.md`, "Rules for data"):

- A change to the folder structure or to any stored file format (`settings.json`, stored event shapes, the types in `domain/*/types.ts` …) without a new migration in `src/main/infrastructure/persistence/migrations/`. A new checksum in `test/architecture/formats.lock.json` is one sign of it; formats outside the lock need the same care.
- A new migration makes no backup, cannot safely run twice, or throws instead of writing to the report.
- Code that reads a file and can crash on an old, unknown or broken file instead of falling back to an empty default.

Security (`docs/architecture.md`, "Security"):

- The renderer reaches the main process by any way other than `window.ibis` (`src/preload/index.ts`).
- Input reaches the main process unchecked: IDs, file names, avatars, SVG from Claude (`safeSvg` in `src/main/domain/svg.ts`).
- A parent action (add a child, approval, settings) that does not go through the parents' check in `src/main/application/behaviors/AuthorizationBehavior.ts`.
- An agent gets a shell (`Bash`), a skill script runs outside the sandbox of `src/main/infrastructure/skills/SandboxSkillScripts.ts` (ADR-029), or a Claude call runs without `--setting-sources project` and `--strict-mcp-config`.
- A Claude call other than the source-search job gets `WebSearch` or `WebFetch`, a search prompt carries data about the child, or a view shows the child the address or content of a find before the parents approved it (ADR-021).
- Secrets, or private details from school notebooks, in code, tests or fixtures.

Claude on a leash (`AGENTS.md`, "Claude integration"):

- A new path to a task, an example or a solution skips the open homework (`src/main/application/methods/homeworkNow.ts`), or a homework photo stores more than its transcription (ADR 036).
- An answer is not checked in the main process (`src/main/domain/practice/checkAnswer.ts`), a solution shows before the task is over, or a task is accepted that is not approved or a checked variant of one (`cleanTask` in `src/main/domain/content/variant.ts`).
- A plan from Ibis skips the checks in `src/main/application/goals/planRules.ts`.

Use cases and events:

- An IPC channel or MCP tool does work itself instead of sending a command or query to the mediator (ADR-002, `docs/adr/002-mediator-with-behaviors.md`).
- A new callback from the composition root into infrastructure that sends a request, so infrastructure decides when a use case runs (ADR-016, `docs/adr/016-driving-adapters-in-presentation.md`).
- An input check (length, clipping, empty, count, format, range, default) in a helper module that a handler calls, or on a destructured input, instead of in the schema (`docs/architecture.md`, "Input validation"). ESLint sees only `input.…` and `args.…` inside a `…Handler` class.
- A new entry in `QUIET` in `test/writingHandlersRaiseEvents.test.ts` whose reason does not fit the ADR that `QUIET_BECAUSE` names for it (ADR-003).
- A write that goes around the unit of work (`src/main/application/behaviors/UnitOfWorkBehavior.ts`).
- A unit-of-work participant whose `commit` swallows a write error, so the command succeeds without its files (`src/main/infrastructure/practice/FileRunningPractices.ts` shows the pattern: log in the chain, reject in `commit`).
- A query that starts a process (a Claude call, a tool check) or changes memory; it is a command (ADR-002).
- A domain rule, default or user text decided in presentation, infrastructure or the renderer instead of domain or application, or written twice.
- A background job or a running practice that would not survive a crash: no job file before the start, or state missing from `tutor/current.json`.

Rules that guard the rules:

- A star amount, a level threshold or a badge rule outside `src/main/domain/progress/rewards.ts`, `level.ts` or `badges.ts`, or a change to them without the simulation in `src/main/domain/progress/rewardSimulation.test.ts` still meeting the targets in `docs/rewards.md`.
- Code outside `src/main/application/methods/nextRound.ts` chooses what the child practises next, or code outside `recordAnswers.ts` changes a learning state (ADR-017, ADR-018).
- An entry is added to `test/architecture/exceptions.ts`. The list may only shrink (`docs/architecture.md`, "Architecture rules").
- A changed or removed entry in `test/architecture/migrations.lock.json` or `test/architecture/formats.lock.json`. Only new keys may appear; a changed `formats` checksum needs a new migration.
- An accepted ADR is changed in substance instead of being superseded by a new one.
- Rust or a native module without a new ADR (ADR-004).
- Teaching content or pre-filled content in code or tests: words, tasks, book names, characters (`AGENTS.md`).
- A hand edit to a third-party skill in `.agents/skills/`. Changes Ibis needs belong in `src/main/infrastructure/agents/skillStore.ts` (`skills/VENDORED.md`).
- A change to an own skill in `skills/` without evals from the `skill-creator` skill.

## Nit at most

Naming, wording, small refactors, docs phrasing and test style are nits. Report at most five nits per review, the most useful first. When there are Important findings, leave the nits out.

## Do not report

- What CI already checks (`.github/workflows/build.yml`): types (`npm run typecheck`), lint and import order (`npm run lint`), formatting (`npm run format:check`), and everything in `npm test`. The table "Rule → check" in `docs/architecture.md` lists every checked rule, among them: the layer rules, the comment rule (ADR-008), one class per file, use case names, a test next to every use case, one request per IPC channel and MCP tool, queries that only read, event handler dependencies, every MCP tool called in its test (`test/architecture.test.ts`); no clock, randomness or `process.env` in domain and application, no input checks inside a handler class, sandboxed windows, links only through `openHttpsLink`, icons only through `Icon.tsx`, no hex, `rgb()` or `hsl()` colours in styled templates (`eslint.config.js`); shipped migrations unchanged (but see the lock files above), a test per migration (`test/migrations.test.ts`); the silent and quiet commands (`test/writingHandlersRaiseEvents.test.ts`); the ADR format (`test/adr.test.ts`); names taken from third-party skills and the update log (`test/vendoredSkills.test.ts`).
- Generated, vendored and reference files: `package-lock.json`, `skills-lock.json`, `out/`, `release/`, `prototype/`, `reference/`, `test/fixtures/`, the content of `.agents/skills/` (except hand edits, see above).
- Style preferences that no rule in `AGENTS.md`, an ADR or `docs/` backs.

## Always check

These rules have no test, so the review is the only guard (the rows marked Review in "Rule → check", `docs/architecture.md`):

- UI: spacing only through the tokens in `src/renderer/src/theme/tokens.css`, colours the lint rule cannot see (named colours, inline `style`, values inside `${…}`) also only through tokens, no emojis as icons (`docs/design-system.md`).
- Logging: a swallowed error in a longer `catch` logs a `warn` or has a `// Why silent:` comment; new log fields hold no content, names or raw kid ids; text of a conversation goes only into the field `content` of a `debug` entry (ADR-033; `docs/architecture.md`, "Logging").
- Language: texts the child or the parents read are German with Swiss spelling (ss); everything else is English. Errors for the child are `KidError` (`src/main/domain/KidError.ts`); errors only Claude or the log see stay English.
- Docs: when a structure or a rule changes, `docs/architecture.md`, the ADRs or `README.md` change with it.

## Evidence

- Every finding names `file:line`.
- A rule break names the ADR or the doc section it breaks.
- Read the code around a line before reporting it. No finding from the diff alone when the context could make it correct.
