# ADR-006: Commands outside the kid's learning raise no events

- **Status:** Accepted
- **Date:** 2026-12-09
- **Amends:** [ADR-003](003-domain-events.md)

## Context

[ADR-003](003-domain-events.md) says every action of the child becomes a domain event, so Ibis learns about it, and the convention test `test/writingHandlersRaiseEvents.test.ts` checks that every command raises one. With CA 8 every channel of the window and every MCP tool became a command. Many of them are not an action of the child in its learning: the parents change settings, the app looks for updates, Ibis acts through its own tools. Before CA 8 none of them told Ibis anything. A sentence in `events.jsonl` for each of them would only make the list Ibis reads at the start of a talk longer.

## Decision

These commands raise no domain event. The convention test lists each of them in its `QUIET` table, with the group it belongs to:

- **App and parents:** settings, the data folder, updates, setting up Claude Code, the parents' password, adding or deleting a kid and drawing an avatar. They do not change what the kid learns.
- **Ibis' own actions:** the commands behind Ibis' MCP tools and the panel (`ibis/*`, `ClarifyWorksheetItem`, `SetDayTimes`, `SetTopicLevels`). Ibis knows what it did; what the kid answers in the panel reaches Ibis as a message of its own.
- **Handed to a job:** uploading material, typing material, retrying a job, returning a worksheet. Claude works on them in the background, and the job raises the event when it is done (`MaterialRead`, `WorksheetChecked`, `WorksheetCheckFailed`).
- **No change:** opening a worksheet's PDF.
- **The parents take material back:** `WithdrawMaterial`. Its tasks and words go away; Ibis sees that in the content, as before.

Every other command raises at least one event, as ADR-003 says. A new command goes into `QUIET` only with a new ADR or an amendment of this one.

## Consequences

- `events.jsonl` keeps only what the kid did in its learning, as before CA 8.
- The convention test still forces a decision for every new command: an event, or a line in `QUIET` with its group.
