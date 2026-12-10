# ADR-003: Aggregates raise domain events, the unit of work writes them

## Status

Accepted

## Context

Ibis learns what the child does by hand through events in `events.jsonl`. The rule is that every action of the child becomes an event. Goals reported their events in the domain, but topics, subjects, material and worksheets called `pushEvent` in the IPC handler, with free text.

A new entry point such as an MCP tool could forget the event, and the same action read differently depending on where it happened. Some actions also have to change a second aggregate, for example goals follow when two topics are merged. World-builder, the model for the layers, only reports events to the outside.

## Decision

We will let the aggregates raise domain events as part of each change, and the unit of work behavior writes them and turns them into the text for Ibis after a successful save. Other aggregates follow an event through domain event handlers that run before the save, inside the same command.

## Consequences

- "Every action becomes an event" holds for every entry point by itself. A convention test checks that every writing command raises an event.
- Event types are code and can be tested; the text for Ibis lives in one place.
- Saving must read and clear events robustly, so no event is lost (PR #25).
- Domain event handlers make one command change several aggregates. A handler that writes content outside the aggregates runs after the save as best effort, with no retry and no events of its own. An outbox comes only when there are more of them. How both kinds run is in [docs/architecture.md](../architecture.md#mediator-and-behaviors).
- [ADR-005](005-practice-steps-raise-no-events.md) and [ADR-006](006-commands-outside-learning-raise-no-events.md) narrow the rule for the steps of a running practice and for commands outside the child's learning.
