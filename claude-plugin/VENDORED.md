# Skills from other people

Two skills come from other people (both MIT license). They are not in this folder but in `.agents/skills/`, installed with [`npx skills`](https://skills.sh). `skills-lock.json` records the source and commit.

| Skill | Source |
|---|---|
| `teach` | [mattpocock/skills](https://github.com/mattpocock/skills) (`skills/productivity/teach`) |
| `solve-math-rigorously` | [googlarz/math-skill](https://github.com/googlarz/math-skill) |

Update both (run in the project folder, then check the diff and run `npm test`):

```sh
npx skills update -p -y
```

Add another one:

```sh
npx skills add <owner/repo> -s <skill> -a codex -y
```

`-a codex` puts the skill in `.agents/skills/` (without `-a` the CLI asks, with `-a claude-code` it lands in `.claude/skills/`).

Never change the files in `.agents/skills/` by hand: an update would overwrite the change. What Ibis needs differently, `src/main/plugin.ts` does while it copies the skills into the data folder at every start:

- `disable-model-invocation` and `argument-hint` are removed from the front matter, so Claude may load the skill by itself (`teach`).
- The folder `agents/` is left out (settings for other AI tools).
- A skill with `scripts/` gets a link `.venv` to the app's own Python folder, so its commands (`.venv/bin/python3 scripts/…`) work as written. Claude may run them only in a sandbox (`src/main/mathShell.ts`); the packages come from the skill's `scripts/requirements.txt` (`src/main/tools.ts`).

The copy in the data folder is only made again when a file of the skills changed or a `SKILL.md` is missing (hash in `claude-plugin/.installed`). If you change how `plugin.ts` adapts the skills, raise `ADAPT_VERSION` there.
