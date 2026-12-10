# ADR-006: Commands outside the child's learning raise no events for Ibis

## Status

Accepted

## Context

[ADR-003](003-domain-events.md) says every action of the child becomes a domain event, and the convention test `test/writingHandlersRaiseEvents.test.ts` checks that every command raises one. When every channel of the window and every MCP tool became a command, many of them turned out not to be an action of the child in its learning: the parents change settings, the app looks for updates, Ibis acts through its own tools, or work is handed to a background job that reports its own event when it is done. Ibis knows what it did itself, and what the child answers in the panel reaches Ibis as a message of its own; material the parents take back, Ibis sees in the content.

Before that, none of them told Ibis anything. A sentence in `events.jsonl` for each would only make the list Ibis reads at the start of a talk longer.

## Decision

We will raise no domain event for Ibis from commands that do not change what the child learns: actions of the app and the parents, Ibis' own actions, work handed to a job, commands that change nothing, and material the parents take back.

## Consequences

- Narrows [ADR-003](003-domain-events.md) for commands outside the child's learning.
- `events.jsonl` keeps only what the child did in its learning.
- The convention test lists each quiet command in its `QUIET` table with its group. A new command goes there only with a new ADR, so every new command still forces a decision: an event, or a line in `QUIET`.
- Commands that hand work to a job raise `JobQueued`, which only the app sees: it has no sentence for Ibis and the event log skips it. For Ibis they stay quiet; the job raises the event Ibis reads when it is done.
