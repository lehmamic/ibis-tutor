# ADR-019: Maths follows the maths skill at every step

## Status

Accepted

## Context

Claude reads maths from photos, makes exercises and variants, explains mistakes and checks worksheets. A misread digit or a wrong solution teaches the child something wrong, and neither the child nor the parents notice it. `checkAnswer.ts` compares an answer with a saved solution, so a wrong solution makes it judge wrongly.

The skill `solve-math-rigorously` solves in fixed steps and checks hard, but only some calls used it, and one skill text said that its scripts were not available although the code offers them. `teach` warns against invented methods in maths and leaves open who guarantees a correct one.

The app cannot see whether Claude really checked something. Only macOS has the sandbox in which the scripts may run.

## Decision

We will work with `ibis:solve-math-rigorously` wherever maths is read, calculated, explained or judged, with three separate roles:

- The source (approved material and tasks) gives the method the child learns.
- The skill makes sure that the maths is correct.
- The app alone decides whether an answer is right.

Every maths task that Claude makes carries a `check` (way and result). The app refuses a new maths task or variant without a `check`, or with one that disagrees with the solution, when the answer arrives. A task read from a file also carries its `reading`.

## Consequences

- Parents see unsure readings first, how each solution was checked, and how many tasks were refused.
- `check` is a claim. The app compares its result for the kinds `number` and `choice`; it cannot prove that a script ran or that a second way was used.
- Without the sandbox, the check is a second way without a script, and parents see «ohne Skript».
- Tasks approved before this decision and jobs that were already waiting have no `check`. They stay usable and are shown as «ohne Prüfung».
- One function decides what counts as maths (`src/main/domain/content/mathContent.ts`), by the subject's id or name. A maths subject with an unusual name is not recognised until the function knows it.
- A Gymi subject mixes maths and German. Only its tasks of the kinds `number` and `representation` need a `check`.
- Figures that explain an idea are representations as data ([ADR-015](015-representations-are-data.md)), with no component per figure.
- Material jobs and a diagnosis take longer, so their time limits are higher.
