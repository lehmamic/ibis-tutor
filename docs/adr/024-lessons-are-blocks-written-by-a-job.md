# ADR-024: Lessons are app blocks, written ahead by a job from approved sources, and recommended by an app rule

## Status

Accepted

## Context

The skill `teach` treats the lesson as its main unit: short, one thing, an explanation and an exercise with instant feedback, tied to the mission, with a source. `teach` writes a lesson as an HTML file built from reusable assets. Ibis cannot do that: Claude writes no files in the app, free HTML from Claude is neither safe nor uniform, and the child must not wait minutes while a lesson is written. Until now Ibis explained only in the chat bubble.

[ADR-018](018-learning-methods-are-a-toolbox.md) made learning methods a toolbox where a method picks the items of a round. A lesson has no items to pick: it teaches before the child practises.

## Decision

We will build a lesson only from the app's own blocks (text, example, rule, picture, question, glossary link, lesson link). Claude chooses and fills the blocks; the app checks them (`cleanLesson`), drops what does not fit and refuses a lesson without its frame (objective, purpose, main source, questions). A block the app does not have is reported as missing, never improvised.

A background job of kind `lesson` writes the lesson with high effort, only from the approved material of its topic, every block with its source. Ibis asks for it with `request_lesson`; domain event handlers write lessons ahead after new material is approved and when a stumbling block forms. Maths blocks follow [ADR-019](019-maths-follows-the-maths-skill.md); pictures are templates of the representation library ([ADR-015](015-representations-are-data.md), [ADR-023](023-representation-library.md)).

A parents' setting decides the approval: «Zuerst anschauen» (default) waits for the parents, «Direkt zeigen» lets the app take the lesson over, which then stays in the parents' inbox «zur Kenntnis» until they mark it seen or withdraw it. In the adults' mode the learner's own lessons are taken over at once.

The lesson is a teaching method next to the round methods of ADR-018. The app rule `lessonAdvice` recommends it per topic (`new` for a new topic with a ready lesson, `stuck` for a stumbling block that stays); Ibis offers it, and the app shows it on its own page. The app checks every answer and unlocks the next part only after a right one.

## Consequences

- A lesson is safe and uniform by construction: no HTML, no links, no knowledge outside approved sources.
- Lessons are ready before the child needs them; a missing lesson never blocks a talk.
- Missing blocks show where the app has to grow, in the log and in the parents' inbox.
- Lesson answers do not enter the learning state of the Karteikasten: the lesson teaches, the method practises.
- Older app versions cannot read lesson jobs and lesson steps; migration v19 marks the format.
