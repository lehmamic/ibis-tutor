# ADR-021: Learning phases are an app rule over the methods, computed and never stored

## Status

Accepted

## Context

A round took few items and aimed at weak spots quickly, so large parts of a topic did not come for a long time. The teaching skill `teach` has no assessment at the start and no rule for when to stop bringing new items and switch to practice or review. The self-rating («kann ich», «unsicher», «neu») hung on a goal and was asked again for every exam.

## Decision

We will compute a learning phase per topic from its learning state, above the learning methods, and never store it.

- `domain/methods/phase.ts` names three phases: `overview` (Überblick: not every item was practised once), `consolidate` (Festigen: every item practised once, not all secure) and `maintain` (Halten: every item secure).
- `domain/methods/round.ts` orders each topic's items by its phase: in the overview new items come first and a missed item only after every third new one; in Festigen the method's order stays; in Halten only due items come, and a topic chosen alone is mixed with the other topics of its subject.
- Items named in an active `priorKnowledge` learning record come after the others of the same reason, never not at all.
- The self-rating belongs to the child and the topic, with a date (`ratings.json`). It counts only while the topic has no answers.
- When the child chooses nothing, the app chooses the area: a plan step of today, else the next exam with items never practised, else the current topic, else a topic the mission names, else the whole subject.

## Consequences

- New material in a topic brings it back to the overview without any migration or event.
- The phase is the same for practice with Ibis, practice alone and worksheets, because all of them use `nextRound`.
- A round takes the topics in turns, not the methods; within a topic the method's order stays.
- `next_round` returns `{ phases, items }`, and `get_topic_state` gives Ibis the phase, counts, self-rating and `firstTry` for the prior-knowledge record.
- Methods stay unaware of phases; a new method gets the phases for free through its `summary`.
