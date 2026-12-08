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
- The folders `scripts/` and `agents/` are left out: Ibis gives Claude no shell, and `solve-math-rigorously` says how to work without its scripts.
