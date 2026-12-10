# Ibis Tutor

A learning app for children (Levin, 11, helps build it). It follows the Magpie principle: files in `~/.ibis-tutor` are the system of record, the work happens in focused screens, and the chat is only support. Claude Code (Ibis) guides everything like a tutor: learning goals, learning plan, exercises, worksheets. It sits in a column on every page and controls the UI through the MCP server `ibis` in the main process (`src/main/infrastructure/ibis/`). The work is cut into short conversations (talk, practice, jobs); the memory lives in files (plan, learning journal, events). See `README.md` and `docs/architecture.md`.

- Stack: Electron + React + TypeScript (strict) + electron-vite + next-yak.
- Architecture: the decisions are ADRs in `docs/adr/`. They apply and are not renegotiated; to change one, write a new ADR that supersedes the old one.
  - `src/main` has four layers as folders: `domain` (aggregates, rules, domain events, no IO), `application` (`<aggregate>/commands|queries/<UseCase>`, domain event handlers (`IDomainEventHandler`) in `<aggregate>/eventHandlers/`, `abstractions`, `behaviors`), `infrastructure` (files, Claude, PDF, updates), `presentation` (IPC, MCP, composition root). Dependencies point inward only (ADR 001). `test/architecture.test.ts` checks the layers; its exception list `test/architecture/exceptions.ts` may only shrink (see "Architecture rules" in `docs/architecture.md`).
  - IPC channels and MCP tools only send commands or queries to the mediator; validation, parent permissions, locks, saving and events are done by the behaviors (ADR 002, ADR 003).
  - No Rust and no native modules without a new ADR (ADR 004).
- Language: everything in the repo is English: code, identifiers, comments, tests, docs, ADRs, MCP tools (names, descriptions, parameters), instructions to Claude (system prompts, skills), commit messages and PRs. This holds even when the user writes to the agent in German. Use plain words (Levin reads along).
  - Exception: translatable strings, meaning texts shown in the app and everything the child reads from Claude. The app is German for now (Swiss spelling, ss).
- Claude integration:
  - The skills live in the plugin `claude-plugin/` (`ibis:companion`, `ibis:practice-session`, `ibis:material`, `ibis:worksheet-check`, `ibis:teach`, `ibis:solve-math-rigorously`) and go to every Claude call with `--plugin-dir`. `teach` and `solve-math-rigorously` are third-party skills: they come into `.agents/skills/` with `npx skills add` (sources in `skills-lock.json`), are updated with `npx skills update -p -y` and never changed by hand. What Ibis needs differently, `src/main/infrastructure/claude/plugin.ts` does while copying (see `claude-plugin/VENDORED.md`).
  - Every Claude call runs with `--setting-sources project` and `--strict-mcp-config`: no skills, plugins, hooks, MCP servers or `CLAUDE.md` from the computer.
  - Claude gets `Bash` only for the skills' Python scripts and only in Claude Code's sandbox (no internet, writes only in a scratch folder inside the temp folder, reads only what is on the list), see `src/main/infrastructure/claude/mathShell.ts`. Never allow `Bash` without these rules.
  - Claude decides the flow, but the main process checks the answers (`src/main/domain/practice/checkAnswer.ts`), shows solutions only after the task, and accepts only approved tasks or checked variants of them (`cleanTask`).
  - A new MCP tool goes into `src/main/presentation/mcp/talkTools.ts` or `practiceTools.ts` and only sends a request (`application/ibis/…`), with a test in `test/talk.test.ts` or `test/practice.test.ts`.
  - What the child does by hand becomes a domain event so that Ibis learns about it (ADR 003; the exceptions are ADR 005 and ADR 006). `src/main/application/goals/planRules.ts` checks the plans from Ibis.
  - Background jobs and running exercises must survive a crash (job file before the start, `tutor/current.json`).
  - Live test against the real Claude Code: `node scripts/live-ibis.ts` (not part of `npm test`).
- Data folder `~/.ibis-tutor` (up to 1.0.0-alpha.2 `~/.ibis-studio`): every change to the folder structure or file formats is migrated automatically at app start. Ibis must never crash or show errors because the folder comes from an older version.
  - The folder carries a format version in `~/.ibis-tutor/version.json`. The migrations live in `src/main/infrastructure/persistence/migrations/` (list `MIGRATIONS`). Each migration raises exactly one version (v1 → v2, v2 → v3 …), runs in order before the window opens, and must never change once it has shipped.
  - `migrate` never throws; errors go into the report. A new folder starts in the newest format (no migrations).
  - A migration makes a backup first and can safely run twice. Each one gets a test with a folder in the old format.
  - New fields are optional or get a default value when read. Unknown or broken files lead to an empty default value, never to a crash.
- Styles live in `*.styled.tsx` or in `styled` blocks; colours and spacing only through the tokens in `src/renderer/src/theme/tokens.css` (three layers: primitives, semantics, components; see `docs/design-system.md`).
- No emojis as icons: icons only from `lucide-react` through `src/renderer/src/components/Icon.tsx`. Emojis are allowed only as content (for example a profile picture).
- No pre-filled content and no teaching material in the code (no words, tasks, book names or characters). Content comes only through material upload → Claude → approval by the parents.
- Security:
  - The UI may talk to the main process only through `window.ibis` (preload).
  - The main process checks all input (IDs, file names, avatars, SVG from Claude).
  - Parent actions (add a child, approval, settings) run only after the password (`parentsOnly`). Exception: the mode «Erwachsene» (adults) in `settings.json`, where everything is open.
  - No secrets in the repository, no private details from school notebooks in code or tests.
- Version: semver in `package.json` (`app.getVersion()`, in the UI `__APP_VERSION__`).
- Tests: a test sits next to the file it tests (`domain/topics/TopicBook.test.ts`, `application/goals/commands/AddGoal.test.ts`). Only tests that belong to no single file live in `test/` (architecture, consistency, migrations, integration), with the shared fakes in `test/fakes/`. Code the app runs never imports a test or `test/` (rule `no-test-code`).
- Code style (ADR 007): Prettier formats (single quotes, trailing commas, 120 characters), ESLint checks (`eslint.config.js`, typed rules, imports sorted). One class per file, named like the class; one use case per file; an aggregate's data types go into `events.ts` and `types.ts` of its area. A fire-and-forget promise is written `void promise`. ESLint reads types through TypeScript 6 (`typescript`), the type check uses TypeScript 7 (`typescript-7`).
- Check before every commit: `npm run format`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. The UI self-test `IBIS_SMOKE=picture.png IBIS_HOME=/tmp/x npx electron .` takes a screenshot after `npm run build` (optional `IBIS_THEME=light|dark`, `IBIS_SMOKE_SIZE=1600x1000`, `IBIS_VIEW=plan`, `IBIS_SMOKE_JS=<script>`, `IBIS_UPDATE_FAKE=9.9.0` for the update window, `IBIS_CONFIG_DIR=/tmp/y`). All environment variables: README, "Updates".
- Commit messages: one sentence, lower case.
- Never announce pull requests in Team 007's Teams channel "Pull Requests": Ibis Tutor is a private project.
