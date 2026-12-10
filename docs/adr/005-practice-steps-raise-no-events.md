# ADR-005: A running practice raises one event when it ends, not one per step

## Status

Accepted

## Context

[ADR-003](003-domain-events.md) says every action of the child becomes a domain event, so Ibis learns about it. The practice became commands: `StartPractice`, `SubmitAnswer`, `NextTask` and `FinishPractice`. A practice alone has about eight tasks and up to three tries each, so one event per step would put dozens of lines into `events.jsonl` for one practice.

Ibis does not act on single answers. It needs to know that a practice happened, in which scope, and how it went. With Ibis, the practice episode already tells Claude every answer as it happens.

## Decision

We will treat a running practice as one action: its steps raise no domain event, and `FinishPractice` raises `PracticeFinished` with the result, also when it finishes a practice a crash left behind.

## Consequences

- Narrows [ADR-003](003-domain-events.md) for the steps of a running practice.
- `events.jsonl` stays short and readable for Ibis: one line per practice.
- A practice that is started, left without an answer and never finished leaves no event until the recovery at the next start finishes it.
- The convention test `test/writingHandlersRaiseEvents.test.ts` lists the silent steps in its `SILENT` set and proves they raise none. A new step goes there only with a new ADR, so whoever adds one must decide whether it is part of the practice or an action of its own.
