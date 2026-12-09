# ADR-003: Domain events from the aggregates

- **Status:** Accepted
- **Date:** 2026-12-08
- **Amended by:** [ADR-005](005-practice-steps-raise-no-events.md)
- **Updated:** 2026-12-09: the subscribers are called domain event handlers; both kinds described (CA 9)

## Context

Ibis learns what the child does by hand through events in `events.jsonl`. The rule is: every action becomes an event. Today events are created in different places:

- Goals (`goals.ts`) report their events in the domain.
- Topics, subjects, material and worksheets call `pushEvent` in the IPC handler, with free text.

A new entry point (such as an MCP tool) can forget the event, and the same action reads differently depending on where it happens.

## Decision

The aggregates raise domain events themselves, as part of the change: `goal.rename(…)` creates `GoalRenamed`. Handlers and tools no longer call `pushEvent`.

The `UnitOfWorkBehavior` (see [ADR-002](002-mediator-with-behaviors.md)) collects the events from the aggregates after a successful save, writes them to `events.jsonl` and turns them into the English text for Ibis, in one place.

Other aggregates may follow events of an aggregate, for example goals follow along on `TopicMerged`. This goes beyond world-builder, which only reports events to the outside. What follows an event is a domain event handler: a class that implements `IDomainEventHandler<E>` with `handle(kidId, event)`, lives in `application/<aggregate>/eventHandlers/` and is registered in the composition root. Its name says what follows, for example `GoalsFollowTopicMerge`. There are two kinds:

- **Before the save** (the default): the handler changes another participant of the UnitOfWork (an aggregate). It is part of the command: the UnitOfWork runs it before it saves, its change is saved together with the command, and when it throws nothing is saved and no event is written. Events it raises are handled in the next round; after a fixed number of rounds the command fails instead of looping.
- **After the save** (`afterCommit`): the handler writes outside the participants (content that is no aggregate yet). It runs once per event after all participants are saved and before the events are written. This is best effort with no guarantee: a failure is only logged, the other handlers still run and the command succeeds; there is no retry, and the handler must not raise events. Raising one is a programming error: the command then fails after the save, and its events are not written to `events.jsonl`. An outbox or a retry comes only when there are more such handlers.

## Consequences

- The rule "every action becomes an event" holds for every entry point by itself. A convention test checks that every writing handler creates an event.
- Event types are code and can be tested; the text for Ibis lives in one place.
- It requires robust reading and clearing of events (`takeEvents`, CA 3).
- Once the mediator and UnitOfWork exist (CA 4/5), new code creates domain events only. Until then, and in old code, `pushEvent` stays.
