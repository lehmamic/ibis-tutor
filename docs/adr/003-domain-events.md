# ADR-003: Domain events from the aggregates

- **Status:** Accepted
- **Date:** 2026-12-08
- **Amended by:** [ADR-005](005-practice-steps-raise-no-events.md)

## Context

Ibis learns what the child does by hand through events in `events.jsonl`. The rule is: every action becomes an event. Today events are created in different places:

- Goals (`goals.ts`) report their events in the domain.
- Topics, subjects, material and worksheets call `pushEvent` in the IPC handler, with free text.

A new entry point (such as an MCP tool) can forget the event, and the same action reads differently depending on where it happens.

## Decision

The aggregates raise domain events themselves, as part of the change: `goal.rename(…)` creates `GoalRenamed`. Handlers and tools no longer call `pushEvent`.

The `UnitOfWorkBehavior` (see [ADR-002](002-mediator-with-behaviors.md)) collects the events from the aggregates after a successful save, writes them to `events.jsonl` and turns them into the English text for Ibis, in one place.

Aggregates may react to events of other aggregates, for example goals follow along on `TopicMerged`. This goes beyond world-builder, which only reports events to the outside.

## Consequences

- The rule "every action becomes an event" holds for every entry point by itself. A convention test checks that every writing handler creates an event.
- Event types are code and can be tested; the text for Ibis lives in one place.
- It requires robust reading and clearing of events (`takeEvents`, CA 3).
- Once the mediator and UnitOfWork exist (CA 4/5), new code creates domain events only. Until then, and in old code, `pushEvent` stays.
