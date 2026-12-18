# Ibis Tutor

A learning app for children (the child it is built for, 11, helps build it) on the Magpie principle: files in `~/.ibis-tutor` are the system of record, focused screens do the work, the chat supports. Ibis (Claude Code) tutors from a column on every page (exams, plans, exercises, worksheets) and controls the UI through the MCP server `ibis` in the main process (`src/main/infrastructure/ibis/`). Work runs in short conversations (talk, practice, jobs); memory lives in files (plan, journal, events).

This file holds the rules. Explanations: `README.md` (install, build, release, updates, migrations, environment variables), `docs/architecture.md` (how the code is built, rules and reasons), `docs/adr/` (decisions), `GLOSSARY.md` (terms), `docs/design-system.md`, `skills/VENDORED.md` (third-party skills), `REVIEW.md` (code reviews).

## Architecture

- Stack: Electron, React, TypeScript (strict), electron-vite, next-yak.
- ADRs in `docs/adr/` are binding and not renegotiated. To change one, write a new ADR that supersedes it.
- `src/main` has four layers; dependencies point inward only (ADR 001). Details: [`docs/architecture.md`](docs/architecture.md#architecture-rules).
  - `domain`: aggregates, rules, domain events; no IO.
  - `application`: `<aggregate>/commands|queries/<UseCase>`, domain event handlers (`IDomainEventHandler`) in `<aggregate>/eventHandlers/`, `abstractions`, `behaviors`.
  - `infrastructure`: files, Claude, PDF, updates; driven adapters behind ports, never sends a request (ADR 016).
  - `presentation`: IPC, MCP, drivers (`presentation/jobs/`, `presentation/startup/`), composition root; only presentation sends requests through the mediator (ADR 016).
- `test/architecture.test.ts` checks the layers. Its exception list `test/architecture/exceptions.ts` may only shrink.
- Every rule a tool can check has a check: an ESLint rule in `eslint.config.js` for one file, an architecture test for several files. The table "Rule → check" in [`docs/architecture.md`](docs/architecture.md#rule--check) maps each rule; a new rule gets its row and its check, or goes to `REVIEW.md` as "Review".
- IPC channels and MCP tools only send a command or query to the mediator. Behaviors do validation, parent permissions, locks, saving and events (ADR 002, ADR 003).
- No Rust and no native modules without a new ADR (ADR 004).

## Language

- Everything in the repo is English: code, identifiers, comments, tests, docs, ADRs, MCP tools (names, descriptions, parameters), instructions to Claude (system prompts, skills), commits, PRs. Also when the user writes German.
- Exception: translatable strings (app texts, everything the child reads from Claude) are German for now, Swiss spelling (ss).
- Errors that only Claude or the log see stay English.
- Plain words only for texts the child sees (app strings, Ibis' messages), not for technical documentation.

## Writing documents

For every Markdown document an agent writes or changes here.

- Purpose first, then an overview, then details in sections with headings.
- One statement per bullet or sentence. Rule, reason and location stay apart: the rule as a sentence, the reason as "Why: …", files as a reference.
- Tables for comparisons and mappings, numbered lists for steps, Mermaid diagrams where a flow or structure reads better as a picture.
- Precise technical terms, no paraphrases or metaphors; terms from `GLOSSARY.md`, code identifiers exactly as in code.
- The most important first. Link to the document that explains a topic instead of repeating it.
- A historical document starts with a line that marks it as historical, with purpose and date.
- Exceptions: ADRs in `docs/adr/` follow the ADR format. Skills in `skills/` follow `skill-creator`.

## Claude integration

- Own skills live in `skills/`, third-party skills in `.agents/skills/` (`companion`, `practice-session`, `material`, `worksheet-check`, `representations`, `source-search`, `lesson`, `teach`, `teach-in-ibis`, `solve-math-rigorously`). At start the app copies all of them into the skill store `~/.ibis-tutor/agent-skills/` (ADR 028).
- Every agent opens the skill store with `--add-dir`; there is no Claude plugin and no `--plugin-dir`. Skills are named by their folder name, without a prefix. A prompt names a skill only through `IAgentWording.skill`.
- Third-party skills `teach` and `solve-math-rigorously` live in `.agents/skills/` (`npx skills add`, sources in `skills-lock.json`; update only by the steps in [`skills/VENDORED.md`](skills/VENDORED.md#update)) and are never changed by hand. Adaptations happen while copying in `src/main/infrastructure/agents/skillStore.ts` (`skills/VENDORED.md`).
- Create or change an own skill in `skills/` (`companion`, `practice-session`, `material`, `worksheet-check`, `representations`, `teach-in-ibis`, `source-search`, `lesson`, and new ones) only with the skill `skill-creator`: write the text with it, create and run evals, word the `description` so the skill loads at the right time.
  - Why: a skill steers Ibis in every conversation with the child, so it is checked with evals the way code is checked with tests.
- Jobs and conversations reach the agent only through `IAgent` (ADR-027); only `src/main/infrastructure/agents/` starts agent processes and knows an agent's tool names and arguments.
- Antigravity (`agy`, at least 1.6.0) runs only inside the app's sandbox and in a throwaway home per call, without the web (ADR 034; `src/main/infrastructure/agents/antigravity/`). Never print or copy its login files (`agents/antigravity` in the configuration folder of the app).
- Codex (at least 0.179.0) runs only through `codex app-server` in the app's sandbox, without access to files: the app reads for it (`read_file`) (ADR 037; `src/main/infrastructure/agents/codex/`). Never print or copy its login files (`agents/codex` in the configuration folder of the app).
- The roster (`src/main/infrastructure/agents/roster/`) is the `IAgent` every caller gets: it chooses the agent and changes it only when a quota is used up (ADR 035).
- Every agent adapter passes the contract tests in `src/main/infrastructure/agents/agentContract.test.ts`.
- Every Claude call runs with `--setting-sources project` and `--strict-mcp-config`: no skills, plugins, hooks, MCP servers or `CLAUDE.md` from the computer.
- File tools (`Read`, `Glob`, `Grep` …) go only into `--tools`, never into `--allowedTools`: a call reads only its working folder and the folders opened with `--add-dir` (skill store).
  - Why: headless Claude Code reads any path with a pre-allowed `Read`, so a prepared material file could make a job read other folders.
- Only the source-search job has internet: `WebSearch`, `WebFetch` and `Skill`, no `Read`, no `Bash`, no Ibis tools, an empty working folder (ADR 021; `commonArgs` in `src/main/infrastructure/agents/claude/claudeArgs.ts`). The child never searches and sees no find before the parents approved it.
- No agent gets a shell (`Bash`; `NO_SHELL` in `src/main/infrastructure/agents/claude/claudeArgs.ts`). Skill scripts run only through the Ibis tool `run_skill_script`, in the app's sandbox (no internet, writes only in a scratch folder in the temp folder, reads only what is listed; `src/main/infrastructure/skills/SandboxSkillScripts.ts`, ADR 029).
- Claude decides the flow. The main process checks the answers (`src/main/domain/practice/checkAnswer.ts`), shows solutions only after the task, and accepts only approved tasks or checked variants of them (`cleanTask`).
- A new MCP tool goes into `src/main/presentation/mcp/talkTools.ts` (talk, also the subject workspace tools) or `practiceTools.ts` (practice) or `jobTools.ts` (a material job's Claude call) or `skillTools.ts` (every session kind: `run_skill_script`), which `ibisTools.ts` registers per conversation; it takes the `*Args` shape of its request and only sends the request (`application/ibis/…`, `application/workspace/…`, `application/records/…`). The request's handler is registered in `compositionRoot.ts` or in its lists in `presentation/handlers/` (`ibisHandlers.ts`, `workspaceHandlers.ts`). The request's test sits next to its handler; the tool's wiring is checked in `test/talk.test.ts`, `test/practice.test.ts` or `test/jobTools.test.ts`.
- What the child does by hand raises a domain event so that Ibis learns about it (ADR 003; exceptions: [`docs/architecture.md`](docs/architecture.md#tests), `SILENT` and `QUIET` in `test/writingHandlersRaiseEvents.test.ts`).
- `src/main/application/goals/planRules.ts` checks Ibis' plans.
- Background jobs and running exercises survive a crash (job file before the start, `tutor/current.json`).
- Live tests against the real Claude Code: `node scripts/live-ibis.ts`, `node scripts/live-file-access.ts` for the folders a job may read, `node scripts/live-antigravity.ts` for the Antigravity adapter (real `agy`), `node scripts/live-codex.ts` for the Codex adapter (real `codex`), `node scripts/live-failover.ts` for the change of the agent when a quota is used up (both agents), `node scripts/live-skills.ts` for the skill store, `node scripts/live-skill-scripts.ts` for the skill scripts through `run_skill_script` (needs the app's Python), and `node scripts/live-representations.ts run <folder>` for the representation library (not part of `npm test`).

## Data folder

`~/.ibis-tutor` (up to 1.0.0-alpha.2 `~/.ibis-studio`). Ibis must never crash or show errors because the folder comes from an older version. Details: `README.md`, "Version and migrations".

- Every change to the folder structure or a file format is migrated at app start; `~/.ibis-tutor/version.json` holds the format version.
- Migrations live in `src/main/infrastructure/persistence/migrations/` (list `MIGRATIONS`) and run in order before the window opens.
- Each migration raises exactly one version (v1 → v2, v2 → v3 …) and never changes once it has shipped.
- `migrate` never throws; errors go into the report.
- A new folder starts in the newest format, without migrations.
- A migration makes a backup first, can safely run twice, and has a test with a folder in the old format.
- New fields are optional or get a default value when read. Unknown or broken files read as an empty default, never as a crash.

## Logging

- Log only through `ILogger` (`debug|info|warn|error`, area, event key, plain fields). No `console.*` in `src/main`.
- A swallowed error logs a `warn` or has a `// Why silent:` comment.
- Never log the child's content, names or raw kid ids. The only exception is the field `content` at debug level (ADR-033).
- Details: [`docs/architecture.md`](docs/architecture.md#logging).

## UI

- Styles live in `*.styled.tsx` or `styled` blocks; colours and spacing only through the tokens in `src/renderer/src/theme/tokens.css` (primitives, semantics, components; `docs/design-system.md`).
- Icons only from `lucide-react` through `src/renderer/src/components/Icon.tsx`. Emojis only as content (a profile picture), never as icons.
- All UI or UX work (pages, components, layout, colours, typography, interaction, accessibility, design system) uses the `ui-ux-pro-max` skills (for example `ui-ux-pro-max:ui-ux-pro-max`, `ui-ux-pro-max:design-system`, `ui-ux-pro-max:ui-styling`). Token and icon rules still apply.

## Content

- No pre-filled content and no teaching material in code: no words, tasks, book names or characters.
- Content comes only through material upload → Claude → approval by the parents, or as a web find from the source-search job → approval by the parents (ADR 021).
- Exception: Ibis may use the transcription of a homework photo before the approval. It holds no solution, and no task, variant, sheet or lesson may repeat an open homework (ADR 036).

## Security

- The UI talks to the main process only through `window.ibis` (preload); the main process checks all input (IDs, file names, avatars, SVG from Claude).
- Parent actions (add a child, approval, settings) need the password (`access: 'parents'`, checked in `src/main/application/behaviors/AuthorizationBehavior.ts`). Exception: mode «Erwachsene» (adults) in `settings.json` opens everything.
- No secrets in the repository.
- No private details from school notebooks in code or tests.
- The repository is public: never name the child or other family members anywhere in it (code, tests, docs, ADRs, skills, release notes, commit messages, pull requests, issues). Write "the child", "the learner" or «das Kind»; test data uses made-up names. Older files that still name the child are cleaned up separately; do not copy the name from them.

## Tests

- A test sits next to the file it tests (`domain/topics/TopicBook.test.ts`, `application/goals/commands/AddGoal.test.ts`); every command, query and domain event handler has one (rule `use-case-has-test`).
- `test/` holds only tests that belong to no single file (architecture, consistency, migrations, `writingHandlersRaiseEvents`, `reviewInstructions`, integration tests on the real composition root) and the shared fakes (`test/fakes/`).
- Code the app runs never imports a test or `test/` (rule `no-test-code`).

## Code style and comments

- ADR 007: Prettier formats (single quotes, trailing commas, 120 characters); ESLint checks (`eslint.config.js`, typed rules, sorted imports).
- One class per file, named like the class. One use case per file. An aggregate's data types go into `events.ts` and `types.ts` of its area.
- A fire-and-forget promise is written `void promise`.
- ESLint reads types through TypeScript 6 (`typescript`); the type check uses TypeScript 7 (`typescript-7`).
- No comments in code (ADR 008): names, small functions and named constants say what and how; when a comment seems needed, improve the code.
- Allowed: a `Why` comment for something really hard to understand (`// Why: …`, `{/* Why: … */}`) and tool directives (`eslint-disable… -- reason`, `@ts-…`).
- Knowledge about a whole part goes into `docs/`, not a file header. The architecture test checks `src/`, `test/`, `scripts/`.

## Before every commit

1. `npm run format`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
2. Optional UI self-test after the build: `IBIS_SMOKE=picture.png IBIS_HOME=/tmp/x npx electron .` takes a screenshot without showing a window. Never start the app without `IBIS_SMOKE` in an agent run (no `npm run dev`, no bare `npx electron .`): a visible window takes the user's focus. Options (`IBIS_THEME`, `IBIS_SMOKE_SIZE`, `IBIS_VIEW`, `IBIS_SMOKE_JS`, `IBIS_UPDATE_FAKE`, `IBIS_CONFIG_DIR`) and all other environment variables: [`README.md`](README.md#environment-variables).

## Versions, commits and pull requests

- The version is semver in `package.json` (`app.getVersion()`, in the UI `__APP_VERSION__`).
- A commit message is one sentence in lower case.
- Never announce pull requests in Team 007's Teams channel "Pull Requests": Ibis Tutor is a private project.
