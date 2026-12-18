# ADR-033: Agent texts in the log only at debug, and never off the computer

## Status

Accepted

## Context

The app log showed that an agent call started and ended, but not what happened in between: which skill was loaded, which files an Ibis tool read and wrote, which script ran, what the app sent and what the agent answered. Without that, nobody can tell from the log whether a skill works as intended.

Most of it is metadata. The texts are not: instructions, messages, answers and tool arguments hold what the child wrote and may hold its name. The log held no content of the child at all until now, and parts of it leave the computer: the parents can attach log entries to a public GitHub issue and save the log to pass it on.

## Decision

We will log metadata about every agent call, tool call and skill script at `info`, and their texts only at `debug`, in one reserved field.

- The field `content` is the only place for text of a conversation. `toLogRecord` writes it at `debug`, redacted and cut to 2000 characters, and replaces it by `[hidden]` at every other level.
- `debug` is off unless `IBIS_DEBUG` is set.
- An entry with `content` never leaves the computer through the app: feedback excerpts leave it out, also when the parents chose it, and so does the saved log.
- Names that a model chose (skill, script, tool) are logged only when they match the pattern of such a name, else as `invalid`. Names of the child's own files are never logged.
- All entries of one agent call share one `correlationId`: the id of its episode.

We considered:

| Alternative | Why not |
| --- | --- |
| Metadata only, no texts | Does not show what was sent and answered. |
| Texts at `info` | The child's words would be in every log and in every excerpt. |
| A separate file for texts | A second file to rotate, read and group; the log viewer could not show a call as one group. |

## Consequences

- Whoever sets `IBIS_DEBUG` finds the child's words and possibly its first name in `main.log` and on the console. The redactor hides ids, paths and tokens, not names.
- Turning debug off does not remove entries already written; they go with the rotation of the log or by deleting the files.
- The log folder itself is not filtered: whoever copies `main.log` by hand, or copies entries from the log viewer, copies the texts too.
- New code that logs text of a conversation uses `content`; any other field with such text breaks the privacy rule and is found in the review.
