# ADR-013: App feedback raises no events for Ibis

## Status

Accepted

## Context

Ibis Tutor lets people report bugs, wishes and questions about the app as a prefilled GitHub issue. Six commands carry this: `PrepareFeedback`, `SubmitFeedback`, `SendFeedback`, `DiscardFeedback`, `ShowFeedbackFiles` and `CopyFeedback`. The child can start feedback in kids mode (`PrepareFeedback`, `SubmitFeedback`), and the parents send it or discard it.

[ADR-003](003-domain-events.md) says every action of the child becomes a domain event. [ADR-006](006-commands-outside-learning-raise-no-events.md) makes commands outside the child's learning quiet and asks for a new ADR for every new entry in the `QUIET` table. Feedback the child starts is an action of the child, but it is about the app, not about what the child learns.

## Decision

We will raise no domain event for Ibis from the six feedback commands. Feedback is about the app, also when the child writes it.

## Consequences

- Narrows [ADR-003](003-domain-events.md) for app feedback, in the same way as ADR-006.
- Ibis does not learn from the child's feedback, and `events.jsonl` stays about learning.
- The six commands stand in the `QUIET` table of `test/writingHandlersRaiseEvents.test.ts` in their own group `app feedback`.
- A later MCP tool through which Ibis drafts feedback from a talk is Ibis' own action and needs no event either.
