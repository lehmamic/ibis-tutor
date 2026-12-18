# ADR-037: Listening is a direction with its own learning state, and the window gets the text only to play it

## Status

Accepted

## Context

Writing a word, writing it after hearing it and understanding it by ear are different skills. One learning state per word ([ADR-017](017-learning-state-belongs-to-child-and-item.md)) would call a word secure that the child never understood by ear.

- The window never holds the solution of an open task. The text of a dictation is its solution.
- The computer reads aloud in the window (Web Speech API). Measured in Electron: 180 local voices, the first sound after 1 to 65 ms.

## Decision

We will treat each way to hear a word as a learning item of its own, and hand the window a text only at the moment it plays it.

- **Directions:** `hear-write` (dictation) and `hear-meaning`. The state key is `<wordId>~<direction>`, built and read only in `domain/methods/direction.ts`. The plain word id stays the state for writing.
- **When they count:** only with `Subject.listening`, which the parents turn on. A goal needs `scope.listening` in addition; a goal without it gets no listening. A direction enters a round only after the word was practised in writing.
- **Listening text:** each question is a normal task with `listen`. Questions with the same `textId` stay together in a round.
- **Text on demand:** a view only says that a task can be heard. The command `Listen` returns the text and the language, counts the plays and refuses the fourth one in a practice test. The transcript comes into the view after the last question of the text that this practice has; a round may hold only the due ones.
- **Voices:** only voices with `localService`, ranked by the parents' choice, the region and the quality. Without a voice of the language the app says so and never uses another language.
- **Event:** `Listen` raises no event, like the other steps of a practice ([ADR-005](005-practice-steps-raise-no-events.md), [ADR-010](010-ibis-practice-steps-raise-no-events.md)).
- **Paper:** a worksheet never holds a listening item.

We considered:

| Alternative | Why not |
| --- | --- |
| One learning state for all directions | It hides that a child cannot understand a word by ear. |
| The text in the view, hidden by the window | The solution of an open task would lie in the window. |
| Audio files made ahead | Needless with this start time; they need storage, a job per text and a clean-up. |
| A voice service on the internet | The child's material would leave the computer. |

## Consequences

- Turning listening on adds items to every practised word, so a secure topic goes back to «Überblick». The switch says so.
- Turning it off keeps the states; they count again when it is turned on.
- «10 Wörter sicher» and the word counts still count words, not directions.
- Which voices exist depends on the computer. A missing one is named to the child and to the parents, who can open the system settings.
- While a voice is missing, listening tasks still come up until the parents turn listening off.
