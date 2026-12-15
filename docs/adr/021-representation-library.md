# ADR-021: Representation templates live in one shared library with versions, and Claude reuses, checks and revises them

## Status

Accepted

## Context

[ADR-015](015-representations-are-data.md) made figures data: a template in a restricted language plus values. Each task held its own copy of the template that Claude wrote while reading the material. Nothing connected two tasks that showed the same kind of figure, so Claude wrote a new template for every sheet, a template that looked wrong could not be fixed in one place, and Claude never saw what it had drawn.

Material for this child, for other children and from other books will bring figures that nobody knows today. The app has to learn them from the material itself, check them against the photo, and improve them when the child or the parents say that a figure looks different from school.

## Decision

We will keep every template in one library in the data folder, shared by all children of the installation, as numbered versions with name, description, keywords, origin and the crop of the exercise it was made from. A task keeps a snapshot of the template and a reference `{ id, version }` to the library. A new template or version waits for the parents' approval together with the job that made it; in the adults' mode it is approved at once. Claude reaches the library during a material job through two MCP tools on a job token: `find_representations` to reuse an approved template first, `draw_representation` to see its template as a picture next to the crop from the photo, at most three times per template. A report «sieht anders aus als in der Schule» starts a revision job that proposes the next version.

## Consequences

- A new kind of figure needs neither code nor release: Claude builds it once, the parents approve it once, and later material reuses it.
- A task never changes by itself: a new version replaces a task's snapshot only on approval and only where the task's values still fit the new version; other tasks keep the version they had.
- The library is shared by all children, so its repository re-reads the file on commit and replays only its own changes (`propose`, `decide`) under the lock `representations`.
- When a figure cannot be built, the task keeps the crop from the photo («aus dem Heft») instead of a figure, and the parents' evaluation counts these fallbacks.
- Claude in a job gets an MCP server for the first time; its token lives only during the Claude call and sees only the two library tools.
- Drawing needs an offscreen Electron window (`FigureImages`); without it `draw_representation` refuses and Claude decides without the picture.
