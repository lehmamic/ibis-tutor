# ADR-009: Background jobs report through commands, only the Ibis conversation writes events by hand

## Status

Proposed

## Context

The job runner saved job files itself under the old practice lock, changed their status directly and wrote `MaterialRead` with `eventLog.tell`. A recovered practice wrote `PracticeInterrupted` the same way. So `inbox/<id>.json` had two writers, and events came from outside the unit of work, against [ADR-002](002-mediator-with-behaviors.md) and [ADR-003](003-domain-events.md). The architecture review of 2026-12-10 found this (task "CA 15").

Most of these writes change an aggregate: a job's run steps, a practice that ends. Two do not. A message the child writes while Claude is missing, and talk lines Ibis has not heard yet, change no aggregate; they are mail for the next talk.

## Decision

We will change a job only through commands sent by the job runner as the app, with the job raising its own events, and we will let only the Ibis conversation (`IbisHost`, `transcript`) write to `events.jsonl` without a command.

## Consequences

- `inbox/<id>.json` has one writer, the job repository in the unit of work. A test checks it.
- `MaterialRead` comes from the job when its result is recorded; `PracticeInterrupted` comes from the practice when it is finished as recovered.
- The run steps that tell Ibis nothing (starting a run, failing, closing a worksheet check) are quiet like the app actions of [ADR-006](006-commands-outside-learning-raise-no-events.md) and stand in its `QUIET` table as "step of a running job".
- `RecordJobResult` only records Claude's result; the adults' auto-approval follows as its own command, `ApproveJob`. If the approval fails, the job keeps its result and waits, and `approveWaiting` approves it at the next app start.
- A convention test lists the places that may write events by hand. A new place needs a new ADR.
- Narrows [ADR-003](003-domain-events.md) and extends [ADR-006](006-commands-outside-learning-raise-no-events.md).
