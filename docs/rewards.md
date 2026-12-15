# Rewards: stars, levels and badges

This document states how the child earns **Sterne** (stars), reaches a **Stufe** (level) and gets **Abzeichen** (badges), which targets the rules must meet, and how the simulation checks them.

## Overview

- Stars come mostly from progress in the **Lernstand** (learning state), only a little from single right answers.
- Each level needs more stars than the one before.
- A simulation plays typical courses through the real learning method and the real rules; `npm test` fails when the targets below are missed.
- Why: a reward for quantity makes a child search easy tasks; a reward for progress keeps the reward and the learning on the same side.

| What | Where |
|---|---|
| Star rules, cap per session | `src/main/domain/progress/rewards.ts` |
| Level thresholds, level floor | `src/main/domain/progress/level.ts` |
| Badges | `src/main/domain/progress/badges.ts`, `Progress.record` |
| Progress facts of a round | `LearningStates.record` in `src/main/domain/methods/LearningStates.ts` |
| Stumbling block overcome | `topicStumblingBlocks` in `src/main/domain/methods/stumblingBlocks.ts`, `clearedBlockKeys` in `learnAndReward.ts` |
| Counting at the end of a practice, a sheet check or a clarification | `src/main/application/methods/learnAndReward.ts` |
| Simulation and targets | `src/main/domain/progress/rewardSimulation.ts`, `rewardSimulation.test.ts` |
| Replay of a real data folder | `scripts/simulate-rewards.ts` |

## Star rules

| Event | Stars |
|---|---|
| Right on the first try | 2 |
| Right on the second try | 1 |
| Wrong, shown or skipped | 0 |
| A card climbs to a box it never reached before | 40 per box |
| An item becomes **sicher** (secure) for the first time | 60 |
| A whole topic becomes secure | 100 |
| A stumbling block is overcome | 60 |
| A planned step is done | 40 |
| Cap per session | 400 |

- A mistake never costs a star.
- An item remembers the highest box it reached (`top` in `learning.json`); climbing back after a mistake is no new progress. Why: relearning and repeating known items would otherwise pay again and again.
- A stumbling block is overcome when it is cleared by the topic rule (`topicStumblingBlocks`: a block forms after 3 mistakes with the same label on 2 days and clears after 5 right answers in a row). The profile keeps each overcome block as `<topicId>:<label>` (`overcomeBlocks`), so the stars and the badge come once per topic and label.
- Why one rule: the reward and the learning record «misconception corrected» follow the same block, so the child is never rewarded for a block that never formed.
- Answers during a practice show only the answer stars; the end screen lists every part of the reward (`Reward.parts`).
- A finish that was cut off and runs again finds the answers already in the learning state and gives only the answer stars for that run. The profile counts each session once (`countedSessions`).

## Level rules

| Level | Stars needed for the next level |
|---|---|
| 1 → 2 | 180 |
| n → n + 1 | 180 + 80 · (n − 1) |

- `levelFromStars(stars, floor)` returns the level, the stars in the current level (`rest`) and the stars the current level needs (`next`).
- `levelFloor` on the profile holds the level a child had under the old rule (every 400 stars) when it is higher; the shown level never sinks below it.
- `levelFloorStars` holds the stars at the moment the floor was set; stars won after it fill the bar of the floor level and lift the child from there (`levelOfProfile`).
- With a floor, the shown level is the higher (level, then rest) of the plain level and the level climbed from the floor, so neither the level nor its bar ever goes back.
- A missing or broken `levelFloorStars` reads as the fewest stars that gave the floor level under the old rule (`400 × (levelFloor − 1)`).
- The level is computed in closed form, so a huge or broken star count returns at once.
- A topic pays its «secure» stars once (`securedTopics` on the profile), like a stumbling block (`overcomeBlocks`).
- A finish that runs again after a crash keeps the session, its stars, its reward parts (`reward`) and the topics it secured (`securedTopicIds`) as saved the first time.
- Migration 16 (`016-reward-levels.ts`) sets the floor and the stumbling blocks that were already overcome; all stars stay.
- Migration 16 also sets `top` on a card that fell back before the update: the highest box its right answers can have reached (three per box). Why: climbing back is no new progress, and the guess is never lower than the real height.

## Badges

| Badge | Given once when |
|---|---|
| «7 Tage am Stück» | 7 days of practice in a row |
| «Alles richtig» | a session with every task right on the first try |
| «10 Wörter sicher» | 10 words are secure |
| «Thema sicher» | a whole topic became secure |
| «Stolperstein besiegt» | a stumbling block was overcome |
| «Prüfung vorbereitet» | every step of an active exam is done before the exam date |

## Targets

| Course | Target | Simulated (median of 8 seeds) |
|---|---|---|
| 4 practices per week, 10 tasks, 70 % right on the first try for new items | level 2 after about one week (4 to 10 days) | day 7 |
| same course | levels 2 → 3 and 3 → 4 each take 5 to 10 days | 5 and 10 days |
| same course | level 9 → 10 takes at least 2 weeks | 18 days |
| 4 practices per week of only secure items | at most 1/3 of the stars of the normal course after 4 weeks | 0.29 |
| 12 practices per week of only secure items (grinding) | less than 2× the stars of the normal course after 4 weeks | 0.85 |
| today's rules (before this change), normal course | baseline, not asserted | a level every 3.5 practices, level 10 on day 52 |

- The new rules give a level every 8.7 practices in 26 weeks (old: 3.5), level 10 on day 105 (old: day 52).
- 12 practices per week of new items (an eager child) give about 3× the stars of the normal course: more practice is more learning, and each item pays its progress only once.

## Simulation model

- Items: 20 at the start, 10 new ones per week, 10 per topic, all words.
- Each practice picks its items with the real `FlashcardBox.next` and records the answers with the real `LearningStates.record`.
- An item in box 1 is right on the first try with 70 %, an item in box 5 with 95 %, linear in between; a wrong first try is right on the second try with 50 %.
- Half of the normal practices finish a planned step; courses of only secure items finish none, because the child chose them alone.
- The model is not the child. `scripts/simulate-rewards.ts` replays a copy of a real data folder with the old and the new rules and prints only numbers per week:

```sh
node scripts/simulate-rewards.ts /path/to/a/copy/of/the/data/folder
```

- Never copy the output or the data folder into the repository.
