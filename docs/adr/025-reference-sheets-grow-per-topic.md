# ADR-025: One reference sheet per topic, extended by a job with every lesson and kept in versions

## Status

Accepted

## Context

The skill `teach` keeps reference sheets next to its lessons: the main points, compact and printable. A lesson is read once, a reference sheet often. `teach` writes them as files; Ibis writes no files, and free HTML from Claude is neither safe nor uniform ([ADR-024](024-lessons-are-blocks-written-by-a-job.md)). The glossary of a subject existed only as data in the workspace.

## Decision

We will keep exactly one reference sheet (Spickzettel) per topic, built from the lesson blocks without questions and checked by `cleanReference` (at least one rule, a character budget for one A4 page, maths examples with a fitting check).

A background job of kind `reference` writes it from the approved material and the lessons of the topic. Ibis asks for it with `request_reference`; domain event handlers extend it after every ready lesson. A job never rewrites the sheet: it gets the current version and the lessons not yet on it, and its result becomes a new version. All versions stay in `references.json`; the child sees the newest, the parents all.

The approval follows the lesson setting of the parents, including the adults' mode and the inbox «zur Kenntnis». Withdrawing material withdraws the sheets whose current version cites it.

The glossary of a subject gets its own page for the child, sorted. Lesson and sheet blocks link to its terms. Sheet and glossary print through the worksheet template (`SHEET_CSS`) to a PDF in the child's `prints/` folder.

During a mock exam (practice mode `test`) the app refuses the sheet, the glossary and their prints.

## Consequences

- The sheet grows with the topic and never loses what the child already knows from it.
- The parents can compare versions and withdraw a sheet like a lesson.
- A withdrawn sheet is not extended by the event handlers; `request_reference` starts it again.
- Withdrawing a sheet stops its open job, and withdrawing a lesson withdraws the sheets whose versions list it.
- The kid data gains `references.json` and the job kind `reference`; migration v20 marks the format.
