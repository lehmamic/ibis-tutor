# Third-party skills

This document lists the skills that come from other people, how to update or add one, and what the app changes when it copies them.

## Overview

Two skills come from other people (both MIT license). They are not in this folder but in `.agents/skills/`, installed with [`npx skills`](https://skills.sh). `skills-lock.json` records the source and commit.

| Skill | Source |
|---|---|
| `teach` | [mattpocock/skills](https://github.com/mattpocock/skills) (`skills/productivity/teach`) |
| `solve-math-rigorously` | [googlarz/math-skill](https://github.com/googlarz/math-skill) |

Never change the files in `.agents/skills/` by hand.

- Why: an update would overwrite the change.
- What Ibis needs differently, the app does while copying (see [What the app changes while copying](#what-the-app-changes-while-copying)).

## Update

Ibis leans on names inside these skills: files, modes, playbooks, scripts. An update can rename or drop one, or bring a new one. The steps below show that work before it reaches the child.

1. **Update.** Start from a clean working tree and run in the project folder:

   ```sh
   npx skills update -p -y
   ```

   Only `.agents/skills/` and `skills-lock.json` may change. Commit nothing yet.

2. **Read the diff of the third-party skills.**

   ```sh
   git add -N .agents
   git diff .agents skills-lock.json
   ```

   Without `git add -N`, `git diff` leaves out new files. Read new files in full, scripts above all, because Claude may run them. Read the security warnings the CLI printed as well. Look for changed rules too, not only for changed names: no test sees the meaning of a sentence.

3. **Check both mapping tables** in `skills/teach-in-ibis/SKILL.md` against the diff: "teach says → in Ibis", and "Moment → Mode of the skill" in the section "Maths". The test names what to look at:

   ```sh
   node --test --env-file=test/test.env test/vendoredSkills.test.ts
   ```

   | The test prints | Meaning | What to do |
   |---|---|---|
   | `missing now` | Our skills, prompts or lists name something the third-party skill no longer has | Use the new name, or drop the place that names it |
   | `new, not mapped` | The third-party skill has a file, mode, playbook or script nobody has decided on | Use it in an own skill, or add it to the lists in `test/helpers/vendoredSkills.ts` with a reason |
   | `named and left out` | An own skill now uses something the list calls unused | Remove the entry from the list |

4. **Adapt the own skills** in `skills/` with the skill `skill-creator`. Never change the third-party skill. A new front matter line or folder is handled in `src/main/infrastructure/agents/skillStore.ts`.

5. **Run the tests and the evals.** `npm test`, then the evals (`evals/evals.json`) of every own skill you changed and of those that use the changed rule.

6. **Run the live test** against the real Claude Code. It needs a logged-in Claude Code and Microsoft Edge:

   ```sh
   node scripts/live-ibis.ts
   ```

7. **Record the update**: add a row at the top of the table in [Update log](#update-log). The commits are in `git diff skills-lock.json`. `npm test` fails until the newest row of each skill is the commit in `skills-lock.json`.

## Add a skill

```sh
npx skills add <owner/repo> -s <skill> -a codex -y
```

`-a codex` puts the skill in `.agents/skills/`. Without `-a` the CLI asks; with `-a claude-code` the skill lands in `.claude/skills/`.

Then add its first row to the [Update log](#update-log), with `–` as the commit before.

## What the app changes while copying

At every start, `src/main/infrastructure/agents/skillStore.ts` copies the skills into the skill store `agent-skills/` of the data folder (ADR-028).

- Why: the copy always fits the app version.

| Change | Why | Applies to |
|---|---|---|
| `disable-model-invocation` and `argument-hint` are removed from the front matter | Claude may load the skill by itself | `teach` |
| The folder `agents/` is left out | It holds settings for other AI tools | All skills |
| A link `.venv` to the app's own Python folder is added | The skill's commands (`.venv/bin/python3 scripts/…`) work as written | Every skill with `scripts/` |

For skills with scripts:

- The agent runs them only through the Ibis tool `run_skill_script`, which starts them in the app's sandbox (`src/main/infrastructure/skills/SandboxSkillScripts.ts`, ADR-029). The system prompt tells the agent that a `.venv/bin/python3 scripts/…` command means this tool.
- The packages come from the skill's `scripts/requirements.txt` (`src/main/infrastructure/setup/tools.ts`).

## Behaviour changes

What Ibis needs differently in behaviour (no files, the ibis tools instead of `MISSION.md` and the other files, rules for a child) is not changed in `teach`. It is written in our own skill `teach-in-ibis`, which is loaded right after `teach`.

## Update log

Newest first, one row per skill and update. `npm test` compares it with `skills-lock.json`.

| Date | Skill | Before | After | What changed | What we adapted |
|---|---|---|---|---|---|
| 2026-12-14 | `teach` | `de544d8` | `665a2d0` | New rule in "Knowledge": only cite URLs opened in this session | `teach-in-ibis`: a source is named by its title, with the page only when it is known, never by a link; two new evals |
| 2026-12-10 | `teach` | `9169c92` | `de544d8` | Only the commit; the content is the same | Nothing |
| 2026-12-08 | `teach` | – | `9169c92` | First install, without `GLOSSARY-FORMAT.md`: upstream removed it on 2026-12-06 (`3e16bfae7f`) | Front matter and `agents/` while copying |
| 2026-12-08 | `solve-math-rigorously` | – | `e71b9f1` | First install | `.venv` link while copying, scripts only in the sandbox |
