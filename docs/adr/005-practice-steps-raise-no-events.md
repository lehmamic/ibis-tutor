# ADR-005: The steps of a running practice raise no events

- **Status:** Accepted
- **Date:** 2026-12-08
- **Amends:** [ADR-003](003-domain-events.md)

## Context

[ADR-003](003-domain-events.md) says every action of the child becomes a domain event, so Ibis learns about it. With CA 7 the practice became commands: `StartPractice`, `SubmitAnswer`, `NextTask` and `FinishPractice`. A practice alone has about eight tasks and up to three tries each, so one event per step would put dozens of lines into `events.jsonl` for one practice. Ibis does not act on single answers: it needs to know that a practice happened, in which scope, and how it went. With Ibis, the practice episode already tells Claude every answer as it happens.

## Decision

We treat a running practice as one action. Its steps (`StartPractice`, `SubmitAnswer`, `NextTask`) change only the practice and raise no domain event. The practice is reported once, when it ends: `FinishPractice` raises `PracticeFinished` with the result (also when a practice a crash left is finished at the next start).

The convention test `test/writingHandlersRaiseEvents.test.ts` checks this: every writing command raises an event, except the commands in its `SILENT` set, and the test proves that those raise none. A new command goes into `SILENT` only with a new ADR or an amendment of this one.

## Consequences

- `events.jsonl` stays short and readable for Ibis: one line per practice.
- A practice that is started and left without an answer and never finished leaves no event until the recovery at the next start finishes it.
- Whoever adds a step to the practice must decide whether it is part of the running practice (silent) or an action of its own (an event), and the convention test forces that decision.
