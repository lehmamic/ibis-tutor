# ADR-036: Codex works through its app-server, and the app reads files for it

## Status

Accepted

## Context

Codex (OpenAI) is the third agent behind `IAgent` ([ADR-027](027-agent-neutral-seam.md)). The facts here come from its documentation and its source at tag `rust-v0.179.0`. Nothing was run with the real Codex; see "Not verified live".

- Codex has no tool that only reads files. It reads files and its own skills through a shell, which no agent gets ([ADR-029](029-skill-scripts-run-in-the-apps-sandbox.md)).
- `codex exec --json` reports errors as plain text. A conversation over several calls needs transcripts on the disk.
- `codex app-server` speaks JSON-RPC over stdio. It has ephemeral threads, several turns per process, typed errors, limits with their reset time, and dynamic tools that the client answers.
- Codex loads skills, plugins and settings of the user from `CODEX_HOME` and from `$HOME/.agents/skills`.
- The refresh token of the login can be used once. Codex guards it with a lock file in `CODEX_HOME`.

## Decision

We will run one `codex app-server` process per call or conversation, give Codex no access to files, and let the app read for it.

- **Reading:** the dynamic tool `read_file` is answered in the app's process (`infrastructure/agents/codex/readFileTool.ts`). It exists only with `readFiles` or `skills`.
  - It reads only below the child's folder (`readFiles`) and the skill store (`skills`), compared by real paths.
  - Every refused path gets the same answer as a missing file.
  - Photos come back as pictures. A PDF comes back as one picture per page, at most ten per call. macOS makes the pictures, without a new dependency ([ADR-004](004-no-rust-for-now.md)).
- **Skills:** the instructions list the skills of the store with their description and file. Codex' own skills are off.
- **App tools:** the app's MCP server, with the tools of the call by name. The token is only in the environment of the process.
- **Other tools:** shell, web search, pictures, sub-agents, apps, plugins and hooks are switched off, and the process has no execution environment.
- **Guard:** the names of the switches can change with a Codex update, so the adapter also has a list of allowed item types. Any other item ends the process and fails the call (`tool.forbidden` in the log). Every request of Codex except `read_file` gets an error.
- **Sandbox:** the process runs in `/usr/bin/sandbox-exec`, like Antigravity ([ADR-034](034-antigravity-runs-in-the-apps-sandbox.md)). It reads the system folders, the Codex program, the login folder and its episode folder, and writes only the last two. The child's folder and the skill store are not released.
- **Home:** `HOME`, the temp folder and the working folder are in an episode folder that is removed at the end. `CODEX_HOME` is one lasting folder, `agents/codex` in the configuration folder, with the login.
- **Web:** `capabilities.web` is `false`, and a call with `access.web` is refused before a process starts ([ADR-021](021-web-sources-only-in-their-own-job.md)).
- **Limits:** only a used-up quota or spend limit is `exhausted` ([ADR-035](035-the-roster-chooses-the-agent.md)). A short rate limit is `failed`.
- **Minimum version:** 0.179.0 (`MIN_CODEX_VERSION`), the version whose source was read.

We considered:

| Alternative | Why not |
| --- | --- |
| `codex exec --json` | No typed limit and no reset time, and transcripts on the disk for a conversation. |
| Codex' own sandbox (`--sandbox read-only`) with its shell | It needs the shell, and which files it can read is not documented. |
| A list of forbidden item types | A new tool of a later version would pass. |
| A home per call, as for Antigravity | Two copies of the login can use the same refresh token, which can log the parents out. |

## Consequences

- All assumptions about Codex are in `infrastructure/agents/codex/codexProtocol.ts`.
- Codex works only on macOS. Elsewhere it can be set up, but Ibis cannot work with it.
- Dynamic tools and execution environments are experimental in Codex and may change with a version.
- A new harmless item type of a later version also ends the call, until it is on the list.
- Codex is switched off until the parents choose it.
- A source search stays with Claude.

### Not verified live

`scripts/live-codex.ts` checks these points with the real Codex. It has not been run.

- Codex starts and logs in inside the sandbox with the released folders.
- The switches are accepted, and the model gets only `read_file` and the app tools.
- The model loads a skill that is only listed in the instructions.
- Nothing of the user (skills, MCP servers, `AGENTS.md`) reaches the thread.
- Limits, reset times, models and the account come in the documented form.
- A practice, material from text, a photo and a PDF work from start to end.
