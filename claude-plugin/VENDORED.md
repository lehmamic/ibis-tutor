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

1. Run in the project folder:

   ```sh
   npx skills update -p -y
   ```

2. Check the diff.
3. Run `npm test`.

## Add a skill

```sh
npx skills add <owner/repo> -s <skill> -a codex -y
```

`-a codex` puts the skill in `.agents/skills/`. Without `-a` the CLI asks; with `-a claude-code` the skill lands in `.claude/skills/`.

## What the app changes while copying

At every start, `src/main/infrastructure/claude/plugin.ts` copies the skills into the data folder.

- Why: the copy always fits the app version.

| Change | Why | Applies to |
|---|---|---|
| `disable-model-invocation` and `argument-hint` are removed from the front matter | Claude may load the skill by itself | `teach` |
| The folder `agents/` is left out | It holds settings for other AI tools | All skills |
| A link `.venv` to the app's own Python folder is added | The skill's commands (`.venv/bin/python3 scripts/…`) work as written | Every skill with `scripts/` |

For skills with scripts:

- Claude may run them only in a sandbox (`src/main/infrastructure/claude/mathShell.ts`).
- The packages come from the skill's `scripts/requirements.txt` (`src/main/infrastructure/setup/tools.ts`).

## Behaviour changes

What Ibis needs differently in behaviour (no files, the ibis tools instead of `MISSION.md` and the other files, rules for a child) is not changed in `teach`. It is written in our own skill `ibis:teach-in-ibis`, which is loaded right after `teach`.
