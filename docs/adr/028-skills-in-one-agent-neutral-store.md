# ADR-028: Skills live in one agent-neutral store

## Status

Accepted

## Context

Before this ADR, the own skills lived in the Claude Code plugin `claude-plugin/`. At start, `infrastructure/agents/claude/plugin.ts` copied it, together with the third-party skills from `.agents/skills/`, to `<HOME>/claude-plugin`. Every Claude call got it with `--plugin-dir`, so every skill was named `ibis:<name>`.

Only Claude Code understands Claude plugins. Antigravity (`agy`) and Codex read skills from a folder `.agents/skills`.

Live checks on 15.12.2026 and 17.12.2026 showed:

| Agent | Finding |
| --- | --- |
| Claude Code 2.1.345 to 2.1.352 | `--add-dir <folder>` loads the skills in `<folder>/.claude/skills`, also when that folder is a link to `../.agents/skills`. Without `--add-dir` it loads none. `--setting-sources project` keeps the user's own skills out; the skills bundled with Claude Code stay. |
| agy 1.5.31 | `--add-dir <folder>` loads the skills in `<folder>/.agents/skills`. It follows no link (neither the folder nor a single skill), does not look in parent folders and ignores a manifest. |

The ADR-027 seam already builds every prompt from a neutral order and `IAgentWording.skill(name)`.

## Decision

We will keep all skills of an Ibis run in one agent-neutral store `<HOME>/agent-skills/`:

- Each skill is a real folder in `<HOME>/agent-skills/.agents/skills/<name>/`.
- `<HOME>/agent-skills/.claude/skills` is a relative link to `../.agents/skills` (a junction on Windows; a copy where links fail).
- The app writes the store again as a whole at start, when the app version, a skill or the venv changed or a file in it was lost or changed (`infrastructure/agents/skillStore.ts`).

We will keep the own skills in `skills/` at the repository root and the third-party skills in `.agents/skills/` (managed by `npx skills`); they meet only in the store.

We will let every adapter open the store its own way. Claude Code gets `--add-dir <store>`; there is no `--plugin-dir` and no Claude plugin.

We will name skills by their folder name, without a prefix. Prompts name a skill only through `IAgentWording.skill`; skills name each other as "the skill `<name>`".

Migration 023 removes `<HOME>/claude-plugin` and the older `<HOME>/.claude/skills`. Backups and the data folder copy skip `agent-skills` and `claude-plugin` (`persistence/rebuiltFolders.ts`).

This ADR supersedes the "installing the plugin" example of [ADR-016](016-driving-adapters-in-presentation.md): that start-up step is now "installing the skill store".

## Consequences

- A second adapter (agy, Codex) only needs its own `--add-dir` (or equivalent) and its own `IAgentWording`; the skills stay as they are.
- The skills bundled with Claude Code (`init`, `run`, `loop` …) still appear in Ibis runs. An Ibis skill with the same name as a bundled one would collide; `scripts/live-skills.ts` fails when an Ibis skill is missing from Claude's list.
- `scripts/live-skills.ts` checks live that Claude lists every Ibis skill, loads one, never sees a probe skill in the user's own skill folder, and runs a maths script through both paths of the store.
- Claude Code shows a skill's folder through the link (`<store>/.claude/skills/<name>`), while the real folder is `<store>/.agents/skills/<name>`. The maths shell allows a script command written with either path and tells Claude the link path (`mathShell.ts`).
- Earlier ADRs name skills with the old plugin prefix (`ibis:solve-math-rigorously`, `ibis:source-search`, `ibis:representations`). These names now read as the plain folder name (`solve-math-rigorously` …); the shipped ADRs stay unchanged.
- Some skills assume tools that are specific to Claude Code today. The follow-up task AG 3 decides how other agents get them:

| Skill | Assumes |
| --- | --- |
| `solve-math-rigorously` | `Bash` for `scripts/*.py` with the app's Python (`.venv` link); Claude only, through the maths shell sandbox (`mathShell.ts`) |
| `representations`, `material`, `worksheet-check`, `teach-in-ibis`, `solve-math-rigorously` | reading `references/*.md` next to `SKILL.md` |
| `worksheet-check`, `material` | reading photos and PDFs in the kid folder (`readFiles`) |
| `source-search` | web search and fetch (only the source-search job, ADR-021) |
| `teach` | writing files; `teach-in-ibis` maps them to Ibis tools, so no file writes are needed |
| all | a skill-loading mechanism (Claude's `Skill` tool) |
