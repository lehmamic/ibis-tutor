# ADR-011: The teach workspace is the subject and lives in the app

## Status

Accepted

## Context

The third-party skill `teach` keeps a workspace of files: `MISSION.md`, `RESOURCES.md`, `learning-records/`, `GLOSSARY.md` and `NOTES.md`. From the learning records it decides what to teach next. Ibis uses `teach`, but in Ibis Claude writes no files: every Claude call runs in a sandbox, and the data folder is the system of record that the app migrates, checks and shows to the parents. So the workspace was missing, and only parts of it existed: goals, the child's own rating of topics, stumbling blocks, material and Ibis' journal.

`teach` names a language or university exams as examples of a workspace. For a child in school the same unit is the subject (Fach).

## Decision

We will make the subject the workspace of `teach` and keep the workspace in the app. Claude never writes workspace files; each `teach` file becomes an aggregate in the child's folder, read and changed only through MCP tools that send a command or a query to the mediator.

| `teach` file | Aggregate (file) | MCP tools |
| --- | --- | --- |
| `MISSION.md` | `MissionBook` (`missions.json`), one per subject | `get_workspace`, `propose_mission` |
| `RESOURCES.md` | approved material, `SourceNotes` (`sources.json`: "use for" lines, reported gaps, contacts) | `list_sources`, `annotate_source`, `note_gap` |
| `learning-records/` | `LearningRecordLog` (`records.json`), numbered per child | `list_learning_records`, `add_learning_record` |
| `GLOSSARY.md` | `Glossary` (`glossary.json`) | `list_glossary`, `add_term`, `update_term` |
| `NOTES.md` | `NoteBook` (`notes.json`) | `add_note`, `update_note` |

The learning objectives of a textbook page are kept on the topic when the parents approve the material. Gaps without a source are computed from topics and approved material, in one place; only gaps Ibis reports are stored. Contacts are entered by the parents only.

The workspace commands raise no domain events for Ibis. Ibis reads the whole workspace with `get_workspace` at the start of a conversation, so its own writes are no news for it. The child confirms a mission in a form, and the answer reaches Ibis as a message like every other form. Corrections of the parents in their area count as "app and parents" in the sense of [ADR-006](006-commands-outside-learning-raise-no-events.md).

## Consequences

- The workspace is checked, migrated and shown like all other data of the child; the parents see and correct every entry.
- A missing workspace file reads as the empty value, so new files need no migration.
- The `QUIET` table of `test/writingHandlersRaiseEvents.test.ts` lists the workspace commands of Ibis as "Ibis' own action" and the parents' corrections as "app and parents", citing this ADR.
- The tools stay close to the `teach` files, so a skill can map each `teach` step to a tool one to one.
- `lessons/`, `reference/` and `assets/` of `teach` are not part of this decision.
