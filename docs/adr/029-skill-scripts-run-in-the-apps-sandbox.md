# ADR-029: Skill scripts run in the app's own sandbox, reached through one app tool

## Status

Accepted

## Context

The skill `solve-math-rigorously` checks maths with Python scripts in its `scripts/` folder (`math_verify.py`, `math_visualize.py`, `math_photo_helper.py` and others). Up to 1.0.0-alpha.10, Claude ran them with `Bash`, limited by Claude Code's own Seatbelt sandbox (`infrastructure/agents/claude/mathShell.ts`): permission rules allowed only `"<venv>/python3" "<skill>/scripts/…"`, and the sandbox settings closed the network and allowed writes only in a scratch folder. Only Claude Code 2.1.337 or newer was known to enforce these settings, so the setup held back the scripts for older versions (`MIN_SANDBOX_CLAUDE`).

The next agents have no such sandbox. Antigravity without an agent definition may run a shell, write files and reach the web; with an agent definition without a shell it cannot start a script at all. Codex has a sandbox of its own with other rules. Every agent would need its own way to confine the same scripts, and a shell is the widest tool an agent can get.

`sympy` can run Python code that hides in a formula, so a formula from uploaded material must never reach the parents' files or the internet. The scripts read their arguments, some read an image from the child's folder (`math_photo_helper.py --input worksheets/…`), some write pictures (`math_visualize.py --output`), and `run_validation_suite.py` starts Python again.

This ADR partly supersedes [ADR-019](019-maths-follows-the-maths-skill.md) and [ADR-021](021-web-sources-only-in-their-own-job.md):

- ADR-019: "the sandbox" in which the scripts may run is now the app's sandbox described here, not Claude Code's. The consequence "without the sandbox, the check is a second way without a script" stays.
- ADR-021: the "maths shell" no longer exists. A search call still reaches no app tool, so it reaches no script.

## Decision

We will run skill scripts only in the main process, through one generic app tool, and give no agent a shell.

- The Ibis MCP server offers `run_skill_script(skill, script, args[])` in every session kind (talk, practice, job). It sends `RunSkillScriptQuery` (`application/skills/queries/RunSkillScript.ts`) through the mediator; the port is `ISkillScripts`.
- `skill` is a folder name and `script` a file name ending in `.py`. The adapter resolves both to real paths and accepts only a regular file directly in `<skill store>/.agents/skills/<skill>/scripts/` (`infrastructure/skills/scriptPath.ts`). A link inside `scripts/` may point to another script there, never out of it. The arguments are a list of strings (at most 32, at most 1000 characters each, no NUL byte) and reach Python without a shell.
- `SandboxSkillScripts` (`infrastructure/skills/SandboxSkillScripts.ts`) starts the Python of the existing venv inside `/usr/bin/sandbox-exec` with the profile of `infrastructure/skills/sandboxProfile.ts`: deny by default, no network, read only system folders, the skill, the child's folder, the scratch folder and the Python folders, write only the scratch folder, start only the venv's and its base Python. The folders reach the profile as `-D` parameters, never as text in it.
- A script runs in the child's folder with `HOME` and `TMPDIR` in a scratch folder outside the data folder, at most 60 seconds, and at most 64 KiB per output stream. The whole process group is killed when the script ends or times out. The tool returns the exit code, stdout, stderr, the files the script wrote in the scratch folder and up to 6 of them as pictures: only regular files (no links) whose first bytes are a PNG or JPEG signature.
- Scripts come only from the skills. The app offers no scripts of its own, so a skill stays updatable as a whole.
- `AgentAccess.skillScripts` means "the app tool `run_skill_script` is granted". The Claude adapter pre-allows `mcp__ibis__run_skill_script` and tells Claude in the system prompt that a `.venv/bin/python3 scripts/…` command in a skill means this tool. `commonArgs` refuses `Bash` in every call (`NO_SHELL`).
- Exercises, a sheet diagnosis and a worksheet check open a job episode of their own for the length of the call, so they reach the tool like material, revision, lesson and reference jobs.
- The setup of Python (venv, packages from the skills, Xcode, download help) stays as it is. Scripts are available when Python is ready, the skill store ([ADR-028](028-skills-in-one-agent-neutral-store.md)) has a skill with scripts, and the computer is a Mac; the version of Claude Code no longer matters.

We considered:

| Alternative | Why not |
| --- | --- |
| Claude Code's sandbox with `Bash` (as before) | Bound to one agent; other agents have no equal sandbox, and each would need its own rules. |
| An App Sandbox helper app with entitlements | Needs a separately signed helper bundle; a Python from Homebrew or python.org cannot live inside it. |
| A container or a virtual machine | Heavy to install for a family computer, slow to start for a check of a few seconds. |
| Running the scripts without a sandbox | A formula from uploaded material could reach the parents' files or the internet through `sympy`. |

## Consequences

- Every agent with MCP tools can run the scripts; no agent gets a shell, and the confinement is the same for all of them.
- `sandbox-exec` is marked deprecated by Apple but ships with macOS 27 and is used by Apple's own tools. If Apple removes it, `available()` turns false and maths falls back to «ohne Skript» (ADR-019).
- Linux would need bubblewrap and Windows an AppContainer; until then scripts run only on macOS, as before.
- `infrastructure/skills/SandboxSkillScripts.ts` is the one file outside the agent adapters that imports `node:child_process` for this purpose (`AGENT_PROCESS_EXCEPTIONS` in `test/architecture/conventions.ts`); it starts no agent.
- The text of the vendored skill still shows `.venv/bin/python3 scripts/…`. The system prompt maps it to the tool; the skill store ([ADR-028](028-skills-in-one-agent-neutral-store.md)) may adapt the text while copying.
- Pictures in tool results cost tokens; the limit of 6 pictures of at most 5 MB as base64 (the API's image limit) keeps that bounded.
- `MIN_SANDBOX_CLAUDE`, `mathShell.ts` and the setup hint «Claude Code zu alt» are gone.
