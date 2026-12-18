# ADR-036: A homework photo is transcribed without solutions, and Ibis may use it before the approval

## Status

Accepted

## Context

The child wants to show a maths homework and ask for help. Two rules of the app meet here:

- Ibis never solves homework. A normal material job returns every task with its solution and a check ([ADR-019](019-maths-follows-the-maths-skill.md)).
- Content comes to the child only after the approval of the parents. A homework is due tomorrow, and the parents may not be at the computer.

A solution that is stored somewhere can reach the child by a tip, a variant, a worksheet or a lesson, even if each prompt says it must not.

## Decision

We will read a homework photo with a job kind of its own, `photo-reading`, and store only a transcription.

- **No solution is stored.** `cleanHomework` keeps a whitelist of fields (number, question, reading, note, the child's own work, file) and cuts the result after every calculation of a printed exercise. A given value («Länge = 12 cm», «1 km = 1000 m») and an exercise with a placeholder or an unknown stay whole. `result` of the job stays empty, so the parents see no solutions either.
- **No private details.** The order and the skill leave the head of the sheet out; `cleanHomework` drops lines such as «Name: …» and «Klasse: …».
- **Ibis may use the transcription before the approval.** It is the child's own sheet from school, not new content. Rejecting the photo takes it from Ibis.
- **The approval means «make similar exercises».** It queues an `exercises` job for the topic, which waits for its own approval.
- **A homework is open for 14 days from the upload,** whatever its status. While it is open, the app refuses or drops every task, variant, worksheet task, lesson block and new exercise that repeats it (`repeatsHomework`). The numbers decide, in any order and whatever the operation; with fewer than two numbers the words decide, in any order. A text is also compared part by part, so a lesson cannot show the calculation next to its result.
- **A homework is no source.** Ibis explains the method from the school way or an approved source.

We considered:

| Alternative | Why not |
| --- | --- |
| Store the solutions and hide them from the child | Every new tool and view would have to hide them again; one mistake gives them away. |
| Wait for the approval before Ibis helps | The help would come after the homework is handed in. |
| Let the child say when the homework is done | The child could end the protection itself; a fixed time needs no button. |
| Only instruct Ibis in the skill | An instruction alone is no check; the app can compare the numbers. |

## Consequences

- The app cannot say whether the homework is right. Ibis looks for the first wrong step with the child instead.
- Limit: Ibis can still calculate by itself and write a result in `say`. The app does not check its words; the skills forbid it, the evals and `scripts/live-ibis.ts` test it.
- The comparison works by numbers only. A word problem in other words with the same numbers is found; a similar exercise that happens to have the same numbers is refused, too, also with another operation («3.4 · 2.75» next to «3.4 + 2.75»).
- Limits of the comparison: an exercise with one number in other words, a missing number filled in («7 + 5 = 12» for «? + 5 = 12»), and a calculation spread over several sentences among other numbers are not found.
- A printed exercise that asks to find the mistake in a finished calculation loses the printed result.
- Practice rounds that already run, printed sheets and lessons written before the upload are not filtered.
- Reading a photo again keeps the old transcription as protection until the new one replaces it, also when the reading fails. Ibis and the inbox do not show it meanwhile.
