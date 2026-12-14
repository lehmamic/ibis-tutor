# ADR-018: Learning methods are a toolbox, and the app decides what comes next

## Status

Accepted

## Context

What comes next was decided in three places: Claude picked tasks from a list in a practice with Ibis, the main process picked tasks around the subject level when the child practised alone, and Claude or a fixed rule picked the tasks of a worksheet. Spaced repetition works only when every due item gets its turn, and Claude sees only a part of the answers and can forget items. At the same time not every content is learned best in the same way, so one fixed rule for everything would have to be rebuilt with every new idea.

The task that asked for this decision calls it ADR-014; that number was already taken.

## Decision

We will put the rules of learning into exchangeable learning methods, and the method of a topic, not Claude, decides what comes next.

- A method (`domain/methods/LearningMethod.ts`) answers three questions: which items come next, what an answer changes in the learning state, and what counts as progress.
- All methods share the same learning state per item ([ADR-017](017-learning-state-belongs-to-child-and-item.md)), so changing the method of a topic loses nothing.
- Every topic has one method. Ibis proposes it, the parents can change it, and the parents' choice wins.
- Practice alone, practice with Ibis and worksheets take their items from one round (`application/methods/nextRound.ts`). Ibis gets it with the tool `next_round`.
- Claude stays free in how it teaches an item: a tip, a variant, an explanation from a source, an earlier end.
- The Karteikasten (`FlashcardBox`) is the first method, for words and tasks. A topic without a choice uses it.

## Consequences

- A new method is one class and one entry in the `MethodToolbox` of the composition root. Practice, worksheets and tools do not change; `test/methods.test.ts` proves it with a sample method.
- The round has no randomness, so the same question gives the same answer and a worksheet holds what `next_round` showed.
- A scope with several topics can hold several methods. The round asks each method for its items and takes turns between them.
- `next_round` replaces `list_due_words`, and `create_worksheet` no longer takes task ids. `list_tasks` stays for looking things up and for variants.
- Whether Claude follows the order is checked by the evals of the skills, not by the app: `show_task` still accepts any item it listed.
- A method with a state of its own that does not fit the shared shape needs a migration and a new decision.
