# ADR-020: A diagnosis is a silent step of the practice with Ibis

## Status

Accepted

## Context

After a wrong answer in maths, Ibis looks for the first wrong step and saves it with `RecordDiagnosis`: a label from a fixed list, the step and the smallest correction. The command writes into the running practice, so `test/writingHandlersRaiseEvents.test.ts` asks for a domain event or for a decision that names it.

[ADR-010](010-ibis-practice-steps-raise-no-events.md) lists the silent steps of a practice with Ibis by name and says that a new one needs a new ADR.

Events tell Ibis what happened without it. The diagnosis is Ibis' own finding, it is saved in the session together with the answers, and the end of the practice already raises its event.

## Decision

We will treat `RecordDiagnosis` as a step of the practice with Ibis: it raises no domain event. The diagnosis reaches later conversations through the session, the stumbling blocks and the topic statistics.

## Consequences

- Extends [ADR-010](010-ibis-practice-steps-raise-no-events.md), which stays as it is.
- `events.jsonl` keeps one line per practice.
- The diagnosis of a returned worksheet is different: it comes from a job while no conversation is open, so it raises `WorksheetDiagnosed`.
- `SILENT_BECAUSE` in `test/writingHandlersRaiseEvents.test.ts` names this ADR.
