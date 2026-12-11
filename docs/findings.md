# Findings

> **Historical document.** Purpose: UI and behaviour findings collected while trying early versions of the app. · Status: not maintained, kept for the record. · Date: 2026-11-30.

## Open

- When an avatar is generated, there should be better visual feedback, e.g. a spinner or a writing pen
- you should be able to set the start of the week, Monday is the default
- there is no margin/padding between the chevron icon and the right edge of dropdowns
- when you click somewhere else, the profile dropdown should close
- no standard calendar dialog/popup
- the date field "what is coming up" is a text area and should also have a title
- the chat lacks context
- after the exercise, it should be saved automatically and there should be an overview of what was entered wrong and what was right
- balance stars, points, levels

## Done

- ~~when the app crashes while generating material, it should pick the task up again automatically~~ done: interrupted jobs restart on the next start (`resumeJobs`), at most 3 tries, then «Nochmals versuchen» (try again)
