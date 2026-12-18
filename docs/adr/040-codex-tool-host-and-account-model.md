# ADR-040: Codex may start its own tool host, and takes the default model of the account

## Status

Accepted

## Context

[ADR-037](037-codex-through-its-app-server.md) was written from the documentation and the source of Codex, without a run of the real program. On 2026-12-18 `scripts/live-codex.ts` ran with Codex 0.179.0 and a ChatGPT login for the first time. It showed three things that ADR-037 did not know:

- Which models exist depends on the account. The app always sent a fixed default model, and Codex refused it in the turn, so every call failed.
- The models call every tool, also `read_file`, from a script that the program `codex-code-mode-host` runs. It lies next to `codex`. When Codex is installed in the user's home, the sandbox released only the file `codex`, so no tool call worked.
- In such a script the answer of a tool is one string. A picture in it reaches the model only when the script hands it on.

This ADR partly supersedes [ADR-037](037-codex-through-its-app-server.md):

- Its "Sandbox" bullet: one more program may start. What the process may read and write stays.
- Its part "Not verified live": the results are below.

Everything else in ADR-037 stays.

## Decision

We will let Codex start its own tool host, and name a model only when the parents chose one.

- **Tool host:** the sandbox releases the one file `codex-code-mode-host` in the folder of `codex`, to read and to start (`infrastructure/agents/codex/codexSandbox.ts`). It runs under the same limits as Codex. No other program next to `codex` is released by this.
- **Model:** a call sends the model the parents saved, unchanged. Without one it sends no model, and Codex takes the default of the account (`infrastructure/agents/codex/codexCallSettings.ts`). The settings show the default that `model/list` reports, and a fallback list until then.
- **Pictures:** the description of `read_file` tells the model how a script hands on the text and the pictures (`infrastructure/agents/codex/readFileTool.ts`).

We considered:

| Alternative | Why not |
| --- | --- |
| Release the whole folder of `codex` | In the user's home this can be a folder with many other programs. |
| Send the first model of `model/list` | Every call would need one more request to learn what Codex chooses by itself. |
| Another fixed default model | It fails again for an account that does not have it. |

## Consequences

- The test call in the settings, a photo, a PDF and a practice work with the real Codex.
- A model the parents chose can disappear from the account. The call then fails, with the reason in the log.
- If a later version of Codex renames the tool host, no tool call works until the name in the sandbox is changed.
- The way a picture is handed on is an instruction to the model, not a guarantee.

Confirmed by the live run:

- Codex starts and logs in inside the sandbox with the released folders.
- The switches are accepted, and neither a shell, a write nor the web was reached.
- The model loads a skill that is only listed in the instructions.
- No skill and no MCP server of the user is known in the thread.
- Limits, reset times, models and the account come in the documented form.

Open after the live run, both seen with `gpt-6-luna` at low effort:

- Material from text often comes back as broken JSON, because this job sends no schema.
- A worksheet check may report the correct result instead of the wrong one the child wrote (one of two runs).
