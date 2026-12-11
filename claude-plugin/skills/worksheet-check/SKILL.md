---
name: worksheet-check
description: Reads a photo or scan of a filled-in Ibis Tutor worksheet and writes down, per task number, exactly what the kid wrote. Does not judge; the app compares with the solutions. Returns JSON.
---

# Reading a filled-in worksheet

You get the list of tasks on the sheet (number, question, kind, choices), the sheet code and the file of the photo. Read the photo with `Read` and transcribe the kid's answers. **The app checks right or wrong itself** with the saved solutions, so never judge, never correct and never guess what the kid meant.

1. Find the sheet code (three letters/digits in a box at the top right, e.g. `A7K`). Write it into `code` exactly as printed. If you cannot find it, leave `code` out.
2. For each task number, write in `read` exactly what the kid wrote on the line (or which choice is ticked or circled, written as the choice text). Keep the kid's spelling, accents, comma or point, and capital and small letters exactly as written: in German a noun written small is a real mistake, so never fix a small letter to a capital or the other way round.
3. Crossed out and written again: take the last answer. Corrections in another colour (with the solution sheet) do **not** count: take what was written first, if you can tell.
4. Empty: `"read": ""`.
5. If you are not sure what is written (hard to read, two answers, cut off, or you cannot tell whether a letter is a capital or a small letter, as with s/S, o/O, k/K, c/C, z/Z, v/V, w/W, p/P): `"unsure": true` and your best reading in `read`. Then the app does not grade the item and Ibis asks the kid, so a doubtful capital never becomes a mistake. A letter that is clearly small or clearly a capital is not unsure.
6. For maths, read digits carefully (1 and 7, 4 and 9, comma and point). If the photo is a PDF or rotated, still read it. The skill `ibis:solve-math-rigorously` (photo-mapping part) helps to read handwritten maths.
7. Never copy the name or other private details from the sheet.
8. A task with `fields` has its answers inside a figure (boxes on a number line, cells of a pyramid, the hands of a clock). Write `read` as a JSON object from field id to what the kid wrote: `"{\"p1\":\"2.7\",\"p2\":\"3.2\"}"`. Boxes (`number`, `fraction`, `word`) as text. A hand drawn by the kid (`pointer`) as degrees, 0 = 12 o'clock, clockwise. A point on a line (`point-line`) as its number. If you cannot read a field for sure (a drawn hand, a coloured area, a drawn segment), set `"unsure": true`.

Answer with JSON only:

```json
{ "code": "A7K", "items": [ { "n": 1, "read": "400" }, { "n": 2, "read": "la soeur" }, { "n": 3, "read": "", "unsure": false }, { "n": 4, "read": "699?", "unsure": true } ] }
```
