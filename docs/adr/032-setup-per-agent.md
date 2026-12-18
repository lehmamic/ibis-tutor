# ADR-032: Every agent brings its own setup

## Status

Accepted

## Context

[ADR-027](027-agent-neutral-seam.md) made calls and conversations agent-neutral, but the setup still knew only Claude Code: one program, one installer, one login. A second agent, Antigravity, is installed, logged in and asked for models and quota in other ways.

Antigravity reads the skills, MCP servers and settings of its home. In the user's own home it would bring the user's configuration into a conversation with the child.

## Decision

We will describe the setup of an agent in its `IAgentSetup`: how to detect it, its oldest usable version, the commands to install, update and log in, the pages a login link may go to, its models and its quota. The setup jobs run these commands without knowing the agent.

- Missing, too old, logged out and ready are states, not errors.
- Programs are installed only with the official script of their maker, after the parents agreed.
- Antigravity runs in Ibis' own home, `agents/antigravity` in the configuration folder, with its own login.
- An agent without an `IAgent` adapter is shown and can be set up, but is never active and cannot be chosen.
- Python stays a separate module; it belongs to the skill scripts, not to an agent.

## Consequences

- A new agent needs an `IAgentSetup`, an `IAgent` adapter and its texts in the window; the jobs, the first start and the settings stay as they are.
- The login of Antigravity for Ibis is separate from the user's own login; whoever uses both logs in twice. They share no entry in the keychain: Ibis' `agy` stores its login only in a file in its own home (`AGY_CLI_FORCE_FILE_TOKEN_STORAGE`).
- The login of Antigravity is not in the data folder, so backups and moves of the data folder never carry it; on a new computer the parents log in again.
- Claude Code has no command for the quota. The app shows only the limit that the test call reports.
- The active agent can change while the app runs: when its login ends, the next one in the settings that is ready takes over from the next job.
