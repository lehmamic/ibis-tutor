# ADR-014: Job progress, cancel and file fixes raise no events for Ibis

## Status

Accepted

## Context

Background jobs now show their progress, can be cancelled, and let the parents fix single files of a batch before approval. Four new commands carry this: `RecordJobProgress` (the runner saves a step of a running job), `CancelJob` (the kid or the parents stop a running job), `RemoveMaterialFile` (the parents take one file and its words and tasks out of a waiting batch) and `ReplaceMaterialFile` (the parents upload one file again, and the batch is read again as one job).

[ADR-003](003-domain-events.md) says every action of the child becomes a domain event. [ADR-006](006-commands-outside-learning-raise-no-events.md) makes commands outside the child's learning quiet and asks for a new ADR for every new entry in the `QUIET` table. [ADR-009](009-jobs-report-through-commands.md) makes run steps that tell Ibis nothing quiet. `CancelJob` is the only one of the four the child can send. It stops work on material, not a step of learning; nothing of the material reached practising yet.

## Decision

We will raise no domain event for Ibis from `RecordJobProgress`, `CancelJob`, `RemoveMaterialFile` and `ReplaceMaterialFile`.

## Consequences

- Narrows [ADR-003](003-domain-events.md) in the same way as ADR-006 and ADR-009.
- Progress saves do not fill `events.jsonl`; a material import can save dozens of steps.
- Ibis does not hear that the child cancelled an import. Ibis sees material only once it is read, through `MaterialRead`, and a cancelled job never gets there.
- In the `QUIET` table of `test/writingHandlersRaiseEvents.test.ts`, `RecordJobProgress` and `CancelJob` stand as "step of a running job", `RemoveMaterialFile` as "parents take material back" and `ReplaceMaterialFile` as "handed to a job".
