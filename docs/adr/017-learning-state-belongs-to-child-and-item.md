# ADR-017: The learning state belongs to the child and the item

## Status

Accepted

## Context

The app has to answer "what can the child do?" for a topic, a subject and an exam. Until now three things answered it. A word had a flashcard box that moved after a single right answer. A task had no state, only counts of right and wrong answers from the last sessions. A subject had a level from 1 to 5 that moved after every practice, although "level 3 in maths" says little when fractions are secure and geometry is not.

Several exams can cover the same words and tasks, and a child practises the same item alone, with Ibis and on paper. A state kept at the exam or at the subject would exist several times and drift apart. The task that asked for this decision calls it ADR-013; that number was already taken.

## Decision

We will keep one learning state per child and item (word or task) and compute every other state from it.

- There are three layers: the answers in the sessions, the learning state per item, and the state of a topic, subject or exam. The first two are stored, the third is always computed.
- The learning state is stored in one file per child, `learning.json`, with the id of the word or task as key. It names no exam, no goal and no subject.
- Only the learning method of the item's topic changes the state, and only through one entry point for all ways to practise (`application/methods/recordAnswers.ts`).
- The answer to a variant counts for the task the variant is based on.
- The subject has no level any more. The level of a single task (1 to 5) stays and only orders tasks, easy first.

## Consequences

- Practising once counts for every exam that covers the item.
- Words and tasks share one shape and one rule, so a topic can show "x of y secure" over both.
- The numbers of a topic, a subject and a goal's scope cannot contradict each other, because none of them is stored.
- Progress looks lower after the change: a word used to count as known after right answers on two days, and an item is secure only after several weeks. The app therefore shows practised and secure items together.
- A finished practice or a checked sheet that is saved twice must not count twice, so each state remembers the session that changed it last.
- Migration v10 moves the flashcards into the learning state, puts every task that was practised before into the first compartment and removes the level of the subjects.
