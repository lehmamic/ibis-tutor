# ADR-034: Antigravity runs in the app's sandbox, in a throwaway home per call

## Status

Accepted

## Context

Antigravity (`agy`) is the second agent behind `IAgent` ([ADR-027](027-agent-neutral-seam.md)). Claude Code limits `Read` to the working folder and the `--add-dir` folders. agy has no such limit. Checked live with agy 1.6.0:

- `read_file` reads every path the process may read. `allowNonWorkspaceAccess: false` has no effect.
- A deny rule compares text. macOS ignores upper and lower case, so `read_file(/…/kids/other)` still lets `/…/KIDS/OTHER/notes.txt` through. A folder made after the start is not on a generated list, and a list that names a link (`/tmp`) also closes the released folders.
- Without an agent file of its own, agy may run a shell, write files and reach the web. With the user's home it loads all skills and MCP servers of the user.
- agy keeps transcripts, prompt titles and caches in its home. `agy conversations clean` leaves the transcript in `brain/`.
- agy must read its login file itself, so nothing outside agy can hide that file from its `read_file`.

## Decision

We will start every `agy` process inside `/usr/bin/sandbox-exec` and in an episode folder of its own, which is removed when the process ends.

- **Read and write limits:** the profile (`infrastructure/agents/antigravity/agySandbox.ts`) denies all reading and writing and releases single folders. Readable are the system folders, the agy program (its folder; below the home folder only the file, except for Homebrew), the skill store, the episode, the login file, and the child's folder only when the call has `readFiles`. Writable is only the episode. Only `/bin/bash` (Homebrew's wrapper) and agy start. Folders reach the profile as `-D` parameters, never as text.
- **Tools:** the agent file of the episode allows `read_file` for files or skills, and `finish` only with a JSON schema. The app tools are allowed by name.
- **Home:** `HOME` is a folder in the episode with a link to the login and the empty marker file without which `agy` ignores it. The login itself lives in `agents/antigravity` in the configuration folder of the app, not in the data folder.
- **Login file:** a deny rule covers its path. In addition the adapter compares the identity (device and inode) of every file agy reads with the login file, also after a new login replaced it, kills agy when they match, and reports the call as failed.
- **Web:** `capabilities.web` is `false`, and a call with `access.web` is refused before a process starts. Skills need `read_file`, and [ADR-021](021-web-sources-only-in-their-own-job.md) forbids files together with the web.
- **Minimum version:** agy 1.6.0 (`MIN_AGY_VERSION`). `--no-server` is new there; without it agy may attach to a server outside the sandbox.

We considered:

| Alternative | Why not |
| --- | --- |
| A deny list per episode with all siblings of the released folders | Another spelling of the path and a folder made later get through (see Context). |
| agy's own `--sandbox` | It limits the terminal, not `read_file`. |
| One lasting home for all calls | Transcripts of the child stay on the disk and reach the next call. |

## Consequences

- The kernel checks the real path, so links, iCloud folders and the number of sibling folders make no difference to what is closed.
- Antigravity works only on macOS, like the skill scripts ([ADR-029](029-skill-scripts-run-in-the-apps-sandbox.md)). Elsewhere a call fails before a process starts.
- The check of the login file runs when agy reports the read. It ends the call, but the content may already be on its way to Google, which issued the login. No tool could carry it anywhere else.
- The sandbox does not limit the network, because agy needs it for the model.
- A crash of the app leaves an episode folder behind; the next call removes folders of processes that are gone.
- A source search stays with Claude.
- The adapter is not connected in `compositionRoot.ts` yet; setup and login are there ([ADR-032](032-setup-per-agent.md)), the choice of the agent (AG 7) follows.
