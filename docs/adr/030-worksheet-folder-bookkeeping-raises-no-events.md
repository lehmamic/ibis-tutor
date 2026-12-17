# ADR-030: Keeping the worksheet folder tidy raises no events for Ibis

## Status

Accepted

## Context

The worksheet folder (`Mappe`) shows every sheet with its state and lets the child print a sheet again, print the solution sheet, and remove a sheet. Opening the sheet's PDF now also writes `printedAt`, so the folder can show the state «gedruckt». Removing a sheet deletes the sheet file, its PDFs and its photos.

[ADR-003](003-domain-events.md) asks for a domain event for every action of the child; [ADR-006](006-commands-outside-learning-raise-no-events.md) allows quiet commands only in named groups and asks for a new ADR for a new group. Neither printing nor removing changes what the child learned: a removed checked sheet keeps its session, stars, learning state and step result.

## Decision

We will raise no domain event for Ibis when the child prints a sheet or removes a sheet. Both commands form the quiet group «worksheet folder».

## Consequences

- `test/writingHandlersRaiseEvents.test.ts` lists `worksheets/OpenWorksheet` and `worksheets/RemoveWorksheet` in `QUIET` with the group «worksheet folder».
- Ibis does not know that a sheet was removed; a removed sheet no longer appears in `listWorksheets`, and its session still counts.
- What the child resolves on a checked sheet (`CorrectWorksheetReading`) still raises `WorksheetReadingCorrected`, because it changes the result.
