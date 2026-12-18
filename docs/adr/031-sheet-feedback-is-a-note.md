# ADR-031: Sheet feedback is a note, and its effects are derived

## Status

Accepted

## Context

After a returned worksheet the child could not say what did not fit. The typical case is a right solution by a way the child does not know from school: the calculation is correct, and the child still does not understand it.

The feedback has to reach many places: orders for material, exercises, lessons, reference sheets and diagnoses, Ibis' tools, the order of a round, the solution sheet and the solution in a practice. Each place could keep its own copy, which then has to be kept in step when the child edits or deletes the feedback.

[ADR-011](011-teach-workspace-is-the-subject.md) already has notes about how the child learns, and lets its commands raise no events.

## Decision

We will store sheet feedback as a note (`Note.feedback`, author `kid`) at the topic, with no second store. Every effect is a pure function over the notes, computed when it is needed. Only the revision of a figure starts a job, because it changes a shared template.

A school way decides the method of an explanation before the source, the maths skill and Claude's own way. Correctness stays with the maths skill.

The three commands raise domain events for Ibis, because the child acts by hand ([ADR-003](003-domain-events.md)).

## Consequences

- Editing or deleting feedback takes effect everywhere at once, without cleaning up.
- The stored explanations of existing tasks stay as they are; the school way is shown next to them.
- The child's free text reaches Claude. It is limited to 300 characters, sent as a data field and marked as data in every order.
- A job that already runs keeps the ways it started with.
- `OpenWorksheet` renders the solution sheet on every open.
