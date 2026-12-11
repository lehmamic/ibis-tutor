# Review instructions

These rules are only for code reviews (GitHub Code Review and `/code-review`). The project rules themselves live in `AGENTS.md`, the ADRs in `docs/adr/`, `docs/architecture.md` and `docs/design-system.md`. Point to them instead of repeating them. Spend the review on what CI cannot see.

## Important: report as bug or risk

Data folder (`AGENTS.md`, "Data folder"; `docs/architecture.md`, "Rules for data"):

- A change to the folder structure or a file format without a new migration in `src/main/infrastructure/persistence/migrations/`.
- A migration that has already shipped is changed. A new migration raises more than one version, makes no backup, cannot safely run twice, throws instead of writing to the report, or has no test with a folder in the old format (`test/migrations.test.ts`).
- Code that reads a file and can crash on an old, unknown or broken file instead of falling back to an empty default.

Security (`docs/architecture.md`, "Security"):

- The renderer reaches the main process by any way other than `window.ibis` (`src/preload/index.ts`).
- Input reaches the main process unchecked: IDs, file names, avatars, SVG from Claude (`safeSvg` in `src/main/domain/svg.ts`).
- A parent action (add a child, approval, settings) that does not go through the parents' check in `src/main/application/behaviors/AuthorizationBehavior.ts`.
- Claude gets `Bash` without the sandbox rules of `src/main/infrastructure/claude/mathShell.ts`, or a Claude call runs without `--setting-sources project` and `--strict-mcp-config`.
- Secrets, or private details from school notebooks, in code, tests or fixtures.

Claude on a leash (`AGENTS.md`, "Claude integration"):

- An answer is not checked in the main process (`src/main/domain/practice/checkAnswer.ts`), a solution shows before the task is over, or a task is accepted that is not approved or a checked variant of one (`cleanTask` in `src/main/domain/content/variant.ts`).
- A plan from Ibis skips the checks in `src/main/application/goals/planRules.ts`.

Use cases and events:

- An IPC channel or MCP tool does work itself instead of sending a command or query to the mediator (ADR-002, `docs/adr/002-mediator-with-behaviors.md`).
- Something the child does by hand raises no domain event (ADR-003). The only exceptions are ADR-005, ADR-006, ADR-009, ADR-010, ADR-013 and ADR-014; check the `SILENT` and `QUIET` lists in `test/writingHandlersRaiseEvents.test.ts` before reporting.
- A write that goes around the unit of work (`src/main/application/behaviors/UnitOfWorkBehavior.ts`).
- A background job or a running practice that would not survive a crash: no job file before the start, or state missing from `tutor/current.json`.
- A new MCP tool in `src/main/presentation/mcp/talkTools.ts` or `src/main/presentation/mcp/practiceTools.ts` whose wiring is not checked in `test/talk.test.ts` or `test/practice.test.ts`.

Rules that guard the rules:

- An entry is added to `test/architecture/exceptions.ts`. The list may only shrink (`docs/architecture.md`, "Architecture rules").
- An accepted ADR is changed in substance instead of being superseded by a new one.
- Rust or a native module without a new ADR (ADR-004).
- Teaching content or pre-filled content in code or tests: words, tasks, book names, characters (`AGENTS.md`).
- A hand edit to a third-party skill in `.agents/skills/`. Changes Ibis needs belong in `src/main/infrastructure/claude/plugin.ts` (`claude-plugin/VENDORED.md`).
- A change to an own skill in `claude-plugin/skills/` without evals from the `skill-creator` skill.

## Nit at most

Naming, wording, small refactors, docs phrasing and test style are nits. Report at most five nits per review, the most useful first. When there are Important findings, leave the nits out.

## Do not report

- What CI already checks (`.github/workflows/build.yml`): types (`npm run typecheck`), lint and import order (`npm run lint`), formatting (`npm run format:check`), and everything in `npm test`, including the layer rules, the comment rule (ADR-008), one class per file, use case names, a test next to every use case (`test/architecture.test.ts`) and the ADR format (`test/adr.test.ts`).
- Generated, vendored and reference files: `package-lock.json`, `skills-lock.json`, `out/`, `release/`, `prototype/`, `reference/`, `test/fixtures/`, the content of `.agents/skills/` (except hand edits, see above).
- Style preferences that no rule in `AGENTS.md`, an ADR or `docs/` backs.

## Always check

These rules have no test, so the review is the only guard:

- UI: colours and spacing only through the tokens in `src/renderer/src/theme/tokens.css`, icons only from `lucide-react` through `src/renderer/src/components/Icon.tsx`, no emojis as icons (`docs/design-system.md`).
- Language: texts the child or the parents read are German with Swiss spelling (ss); everything else is English. Errors for the child are `KidError` (`src/main/domain/KidError.ts`); errors only Claude or the log see stay English.
- Docs: when a structure or a rule changes, `docs/architecture.md`, the ADRs or `README.md` change with it.

## Evidence

- Every finding names `file:line`.
- A rule break names the ADR or the doc section it breaks.
- Read the code around a line before reporting it. No finding from the diff alone when the context could make it correct.
