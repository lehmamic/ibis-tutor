# ADR-010: The steps of a practice with Ibis raise no events either

## Status

Accepted

## Context

[ADR-005](005-practice-steps-raise-no-events.md) made a running practice one action: `StartPractice`, `SubmitAnswer` and `NextTask` raise no domain event, and `FinishPractice` raises `PracticeFinished`. It also says that a new silent step needs a new ADR.

A practice with Ibis has steps of its own. Ibis chooses the subject (`ChooseSubject`), shows a task (`ShowTask`), a variant it made of an approved task (`ShowVariant`) and the solution (`ShowSolution`), and the child answers or asks in the panel (`ActInPractice`). These commands have been in the `SILENT` set of `test/writingHandlersRaiseEvents.test.ts` without a decision that names them.

Ibis does not need events for them: the practice episode tells Claude every step as it happens, and `FinishSession` finishes the practice through the same code as `FinishPractice`, so `PracticeFinished` is raised once with the result.

## Decision

We will treat the steps of a practice with Ibis like the steps of a practice alone: `ActInPractice`, `ChooseSubject`, `ShowTask`, `ShowVariant` and `ShowSolution` raise no domain event, and the end of the practice raises `PracticeFinished`.

## Consequences

- Extends [ADR-005](005-practice-steps-raise-no-events.md) to the practice with Ibis; ADR-005 stays as it is.
- `events.jsonl` keeps one line per practice, with or without Ibis.
- The `SILENT` set in `test/writingHandlersRaiseEvents.test.ts` names ADR-005 and this ADR. A new step goes there only with a new ADR, as before.
