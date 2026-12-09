# How Ibis Tutor is built

This page describes the code as it is today: four layers in `src/main`, a mediator that every channel and tool sends to, and domain events for Ibis. Why it is built this way is in the decisions in [`docs/adr/`](adr/index.md). The rules for the layers are checked by a test, see [Architecture rules](#architecture-rules); [Where things are](#where-things-are) lists the folders.

## The picture in your head

Ibis Tutor is like a restaurant:

- **The user interface** (`src/renderer`) is the dining room. You sit there, look at the menu and order.
- **The bridge** (`src/preload`) is the serving hatch to the kitchen. Only what fits through it gets into the kitchen.
- **The engine room** (`src/main`) is the kitchen. This is where things are saved, checked and cooked.
- **Claude Code** is the host (Ibis). She sits at your table (the Ibis column on the right) and goes with you through the whole meal. She plans with you what comes when (learning goals and study plan), decides during practice what comes next, and asks how it tasted. For this she has an order tablet. With it she can show straight into the dining room what is coming: the **MCP server** `ibis`. For special jobs she also goes into the kitchen, for example «Read this photo and make exercises from it».
- **The folder `~/.ibis-tutor`** is the pantry. Everything lies there as files. At the start, the app first tidies them up to the newest state (migrations, see `README.md`).

```
 User interface (React)     Bridge (preload)         Engine room (Electron main)          Claude Code
 ┌──────────────────┐      ┌──────────────┐       ┌───────────────────────────────┐     ┌──────────────┐
 │ Pages, windows   │ ───▶ │ window.ibis  │ ───▶  │ checks, saves, parents' lock, │ ──▶ │ reads photos,│
 │ Practice, plan … │ ◀─── │ (only these  │ ◀───  │ starts Claude jobs            │ ◀── │ makes        │
 └──────────────────┘      │  functions)  │       └───────────────┬───────────────┘     │ exercises,   │
                           └──────────────┘                       ▼                     │ answers      │
                                                      ~/.ibis-tutor/kids/<id>/*.json    └──────────────┘
```

## Ibis guides everything: goals, plan, practice, worksheets

Ibis sits on the right of every page (`components/IbisPanel.tsx`). You can do everything yourself too; Ibis notices and reacts.

```
 Occasion                  Learning goal (goals.json)     Plan (plan.json)                   Result
 «Test on 4 Dec.» ──▶     Test or topic           ──▶   Steps with a date:           ──▶  ticked off, with «7 of 9»
  (by hand or              first plan by a fixed          Practice · Flashcards · Sheet ·   ──▶ Ibis adjusts the plan
   in the chat)            rule, then Ibis asks:          Mock test · Revise
                           «together or you do it?»
```

**Cutting conversations into pieces («episodes»).** Ibis does not have one endless conversation. Every activity is a short Claude conversation of its own (`src/main/infrastructure/ibis/`):

| Episode | When | End |
|---|---|---|
| **talk** (`talk.ts`, skill `ibis:companion`) | when the app opens, when you write to Ibis | after 15 minutes of quiet or 30 turns |
| **practice** (`practice.ts`, skill `ibis:practice-session`) | an exercise or mock test on the screen | `finish_session` |
| **Jobs** (`infrastructure/jobs/JobRunner.ts`, Claude through `IClaudeRunner`) | read material, text material, check the scan of a sheet | one answer |

- The **memory** is in files, not in the conversation. At the end of a talk episode, Ibis writes a note into the learning journal (`journal.jsonl`). Every new episode fetches goals, plan, results, journal and the new events with `get_overview`. That is why the column starts empty with the greeting at every app start: the chat is not saved, only the journal carries the knowledge on.
- **Conversation without a note**: Every message of a conversation is written at once to `tutor/talk.jsonl` (`infrastructure/ibis/transcript.ts`). When Ibis writes the note, it is removed from there. If a conversation ends without a note (app closed, crash, update, Claude does not answer), the app writes the last messages word for word into the journal itself: at the end of the conversation or at the next start. So when closing, the app never waits for Claude.
- **Events** (`events.jsonl`): What you do by hand (enter a test, tick off a step …) goes to Ibis at once, if Ibis is there right now. Otherwise it comes with the next summary (`learning.ts`; for goals and the plan the domain events, see [Mediator and behaviors](#mediator-and-behaviors)).
- During an exercise, Ibis speaks **right at the task**: one single speech bubble above the task that always shows the newest message, and a question field below it. The chat column steps aside for that time, and messages of the exercise do not go into the chat. If Ibis starts an exercise from the chat, the app jumps straight to the exercise. Ibis mostly does not comment on correct answers (the app shows «Richtig!», meaning «Correct!»), but it does comment on mistakes, help and questions.
- During an exercise, the column belongs to the exercise. At the same time, the next talk conversation already starts in the background («warmed up»). So after the exercise Ibis is there at once, hears the result and adjusts the plan (`host.ts`).
- **Planning together**: Ibis asks with two small forms right in the column how much time Levin has on each day until the test (`days.json`, 0 = no time) and how well he already knows each topic («kann ich» (I can do it), «unsicher» (unsure), «neu» (new), `topicLevels` on the learning goal). Then Ibis spreads the material over the days: new things first, unsure things more often, and at the end mixed with a mock test. The limit set by the parents stays the upper bound.
- **Ibis plans, the app checks**: `plan_goal` is checked with fixed rules (`application/goals/planRules.ts`): no date in the past or after the test, free days stay free, at most as many minutes per day as the parents allow.
- **Worksheets** (`infrastructure/worksheets/worksheets.ts`): Ibis puts them together from approved tasks. Every practice and revision step also works «Auf Papier» (on paper), mixed practice too. There are also free sheets: in the study plan per learning goal on one topic or mixed, on the subject page mixed from the whole subject. Every sheet is saved and has a code (e.g. `A7K`). Open sheets are shown under «Heute» (Today), all sheets at the learning goal, and a finished step keeps the link to its sheet.
- **Handing a sheet back**: If a sheet comes back as a photo, Claude only reads off what you wrote (skill `ibis:worksheet-check`). Whether it is right is checked by the app itself (`worksheetCheck.ts`). The result counts exactly like an exercise (same session, stumbling blocks, stars) and ticks off the step. A free sheet ticks off the next open step with the same topic, a mixed sheet first ticks off a mixed step (`stepForSheet`). If no step fits, it counts as an extra exercise.
- **Mock test**: You choose «Auf Papier» (a sheet in test style) or «Am Bildschirm» (on the screen: an exercise in test mode: one try, no tips, solution at the end).
- **Nothing is left hanging**: Jobs are in the inbox as a file before Claude starts, and carry on after a crash at the next start (`resumeJobs`). A running exercise is in `tutor/current.json` (with Ibis) or `tutor/alone.json` (alone) and is saved after a crash (`FinishPractice` with `recovered`: what was answered counts, no step is ticked). A running conversation is in `tutor/talk.jsonl` and goes into the journal after a crash.
- **Without Claude** the column shows «Ibis macht gerade Pause» (Ibis is taking a break right now). Everything still works by hand: the plan by a fixed rule, worksheets by a fixed rule, practising alone.

## A photo (or a text) becomes an exercise

1. On the **Material** page you drag photos in or write down what you have to learn (`pages/Material.tsx`). You do not have to choose a subject. What you upload together is **one** material (e.g. all pages of a chapter): one entry in `material.json` with all the files (`files`), one job, one approval, one subject and one topic. If you come from a subject or topic page (`#material/<fach>/<thema>`; files put on Ibis are always sorted by Ibis itself), the material goes there: The job keeps subject and topic (`chosen`), and Claude only finds the rest. What the child or the parents correct counts as chosen too and stays when it is read again.
2. The user interface calls `window.ibis.uploadMaterial(…)` with all files at once. The bridge passes this on to the engine room.
3. The engine room (the command `UploadMaterial`) checks the file names and subject and topic, saves the files in `material/` and starts `readMaterial` (`infrastructure/jobs/JobRunner.ts`). Claude reads all files of one material in one call.
4. `readMaterial` (or `addMaterialText`) starts Claude Code with a fixed job and the skill `ibis:material`. Claude may only read (`Read`) and use skills. It recognises subject, topic (one of the topics of the subject or a name for a new one), key words and the matching learning goal; before approval you can correct subject and key words (adults after taking it over, on the Material page).
5. Claude answers with JSON. `clean()` and `cleanTask()` throw away everything that does not fit, for example a multiple-choice task where the right answer is missing.
6. The result lands in the **inbox** (`inbox/`). The user interface gets the message «news» and reloads.
7. A parent approves with the password (`DecideJob`). Only then do words and exercises go into `words.json` and `tasks.json`, each with its topic (`topicId`). A new topic is only created at approval; a topic with the same name in the subject is reused. If no subject fits, the parents create a new one at that point. In the parents' profile there is an overview by subject and topic (`material.ts`). For adults (mode «Erwachsene», meaning «Adults»), the engine room approves the result itself at once. Without a matching subject it creates one (Claude's suggestion, otherwise the first topic); a subject with the same name is reused.
8. On the **Üben** (Practice) page, Ibis (Claude) leads through the exercise, see below. Without Claude the child practises alone: the main process chooses the exercises (`StartPractice`: `pickTasks` around the level, or the due flashcards), checks every answer (`SubmitAnswer`), and counts stars, level and flashcards at the end (`FinishPractice`). The page only shows the screen it gets back (`shared/views/practice.ts`).

## Subjects and topics

Every subject has topics (`topics.json`), for example «Dezimalzahlen» (decimal numbers) in maths or «Unité 2» in French. Material, words, exercises and worksheets belong to exactly one topic (`topicId`). Below that there are small key words (`Task.topic`, e.g. «Runden» (rounding)), as before.

```
 Subject (subjects.json)     Topic (topics.json)              inside (topicId)
 Maths              ──▶     Decimal numbers   current  ──▶   Material · Words · Exercises · Sheets
                     ──▶     Fractions         current         Key words: place value, rounding …
                     ──▶     Angles            finished        (only for revising now)
```

- **Why:** Ibis no longer has to read everything of a subject and decide for itself what belongs together. An exercise, a sheet or new exercises that start on the page of a topic stay in this topic (`practiceStart` with `topicId`; `list_tasks` and `list_due_words` then show only this topic).
- **Who changes topics:** Claude suggests the topic when reading. On the subject page, the child can create topics, rename them, finish them, merge two, and move material into another topic (commands `AddTopic`, `RenameTopic`, `SetTopicStatus`, `MergeTopics`, `MoveMaterial` in `application/topics/commands`). Every rule that changes topics lives in the aggregate `domain/topics/TopicBook.ts` (all topics of a kid) and `Topic.ts`; `src/main/infrastructure/content/topics.ts` only loads the book for the old code that has not moved yet (`infrastructure/jobs`, `material.ts`, `worksheets.ts`, `ibis/`, `index.ts`); its `changeTopicsAndGoals` lets goals follow a topic change on the path of the job runner and of correcting material (it does not retag content). Exercises and words always go along, and when merging, so do learning goals and plan steps: they follow the domain event `TopicMerged` in the same command (`application/topics/eventHandlers`), so topics never call goal code.
- **Safe while Ibis works:** see «Rules for data» below. A merged topic is never deleted, it stays with `mergedInto` as a pointer. An old id that a running job, an open exercise or a saved exercise still holds leads to the new topic this way (`shared/topics.ts`, `canonicalTopic`). An exercise may show what it has already listed, even if the material has been moved in the meantime.
- **Who belongs to which topic:** Every question has exactly one rule: a change in `domain/topics`, a lookup in `src/shared/views/topics.ts` (the domain keeps its own `canonical`, `sameName` and `cleanName`; `test/topicDomain.test.ts` keeps both the same), and all pages, Ibis tools and checks use it. Whoever builds something new with topics uses these rules and does not invent their own.
  - Word, task, material: their `topicId` (the material through its job).
  - Learning goal: its `topicIds`. Without `topicIds` it is about the whole subject. New material never links itself to a goal: If its topic is not at the goal, Ibis is told (domain event `MaterialNotForGoal`, `application/jobs/decide.ts`) and asks the child (`update_goal`). Ratings «kann ich / unsicher / neu» (I can do it / unsure / new) only count for the current topics of the goal (`goalLevels`).
  - Plan step: its `topicId`, always one of the topics of its goal (`stepTopicOf`).
  - What is practised: the learning area `practiceScope`, that is the topic of the step, otherwise the topics of its goal, otherwise the whole subject. If the topic of the step no longer exists, the topics of the goal apply, never silently the whole subject. Whether it is enough for a way is told by `scopeEnough` (sheet, screen, flashcards, mixed); `scopeWays` tells, for every way of a page, whether it is too thin and whether the whole subject would have enough. Step card, goal card and Practice page ask the same rule and show the area the same way (`ScopePath`: «Subject › Topic, Topic» or «Subject · whole subject», in the app «Fach › Thema, Thema» or «Fach · ganzes Fach»). It is never widened silently; only a click by the child practises the whole subject this time (`wholeSubject`), only for the way that is too thin, and only offered if the subject has enough.
  - Sheet: `sheetTopic`, the one topic its tasks come from now (read from `tasks.json`, `sheetTaskTopics`); if they are all deleted, the topic from the print.
  - Which step a returned sheet finishes: its `stepId`, otherwise `stepForSheet` (the next open step whose area contains all the tasks, the narrowest first; a sheet on one topic only finishes a step over the whole subject if it was made for its goal). A free sheet on one topic contains only tasks of this topic.
  - Topic that Ibis created (`fromMaterial`): if its material leaves it, `TopicBook.leave` decides (`application/topics/leaveTopic.ts`: it stays, it merges into the new topic, or it is removed). As soon as the child decides about a topic (rename, finish, or put a topic of their own into it, even in an older version), it belongs to the child and is never removed on its own again.
- **Old folders:** Migration v5 creates a topic «Bisheriger Stoff» (material so far) for every subject with content and attaches everything to it. You can rename it or split it.
- **Several files:** Migration v7 turns `file` of a material entry into the list `files` and tidies up the jobs (no more `batch`, material jobs without a file of their own). Files that were uploaded together earlier stay single materials: They were already read one by one and perhaps approved.
- **Many topics:** Levin gets a new topic per subject about every two weeks. A topic only appears as a card while it is current: new material or an exercise in the last 3 weeks, or a test is still coming up (`RECENT_DAYS` in the query `GetTopicStats`, the same for «Fächer» (Subjects) and «Üben» (Practice)). The others stand folded away under «Frühere Themen» (Earlier topics), one line per topic, with a search field from 8 on. Nothing is saved for this; whoever practises a topic again brings the card back. «Abschliessen» (Finish) moves a topic into the list by hand.
- **The pages:** `#subjects` (all subjects), `#subjects/<fach>` (topics of the subject), `#subjects/<fach>/<thema>` (one topic: how well it sticks, what is in it, stumbling blocks, material, sheets, learning goals).
- **Learning goals and plan:** A learning goal points to topics of its subject (`Goal.topicIds`). In the form, the chosen topics stand as chips in one field; there the child chooses a topic from the list or types the name of a new one (`newTopics`), and the other topics of the subject stand below as suggestions. A typed name counts as the topic of the subject with this name (`sameName`: ignoring upper/lower case and accents), otherwise as a new one. Text that the child has not yet accepted with Enter stays put: The form only saves when the child presses Enter or deletes the text, so nothing is lost silently and nothing is created silently. In the field no line of the list is marked until the child chooses with the arrow keys: Enter takes what was typed (the topic with exactly this name, otherwise a new one), and in an empty field nothing. The field stays even with 10 topics, so that text in it can be deleted. A new topic is only created when the goal is saved (content lock before plan lock), belongs to the child and is never removed when empty. The topic is written first, then the goal that points to it: This way a goal never points to a topic that is missing; if a later step fails, at most an unused topic stays, which the child can merge. Ibis does not create topics this way. An open step belongs to its goal as it is now (`stepTopicOf` in `application/goals/stepTopics.ts`, `PlanStep.align`): same subject, a topic only if the goal still has it. This applies when the goal changes, and when a finished or skipped step is opened again; finished steps stay as they were done. A topic goal that was only finished because no step was open anymore becomes active again on reopening; a deleted goal or a past test takes no open steps. A sheet that the child widens to the whole subject belongs to no goal, like a widened exercise. The page «Üben» (Practice) shows the active learning goals at the top and below them, per subject, the current topics as cards (how much is in it, how much was right on the first try, the next test), earlier topics folded away (if none is current, the three most recently worked on stand there as cards). A click opens `#practice/<Fach>/<Ziel oder Thema>` with the three ways only in this area; a goal practises its topics mixed (`PracticeStart.goalId`), without topics the whole subject. Where «Ohne Ibis üben» (Practise without Ibis), «Nochmals versuchen» (Try again) and the note after an interrupted exercise lead comes from the start of the exercise (`repeatStart`, `practicePage` in `shared/topics.ts`): same step, same topic, same goal, never wider (the order is everywhere step, topic, goal; a topic wins over a goal that comes along, as on the Practice page, which only knows one; an exercise that the child widened to the whole subject counts for no goal). A goal only practises topics of its subject (`practiceScope`). What Ibis hears about an exercise, at the start, at the end, in `lastSessions` (`practised`) and after an exercise alone, comes from `scopeText` (`main/topics.ts`): goal and topics by name, the same as what is practised, even if the child chose «whole subject». `get_learner` counts, in the subject of the exercise, only its area, like `list_tasks` and `list_due_words`. If the goal or topic no longer exists, the page says so; if it now lies in another subject, the page follows it. The numbers per topic come from the query `GetTopicStats` (view model `shared/views/topicStats.ts`); the window only looks them up (`renderer/src/topicStats.ts`), the same for «Üben» and «Fächer». The free lines (`Goal.topics`) are only notes and decide nothing. Every step can have a topic (`PlanStep.topicId`), the card shows its area like the Practice page (`ScopePath`). What a step practises is its **learning area** (`practiceScope` in `shared/topics.ts`): its topic, otherwise the topics of its goal, otherwise the whole subject. Practising with Ibis, alone, on paper, and `list_tasks`/`list_due_words` with `stepId` all ask the same area. It is never widened silently: If it has too little content, the card says so (or the start tells Ibis), and only a click by the child practises the whole subject this time (`wholeSubject`). A free sheet ticks off the next open step whose area contains all its tasks, the narrowest first (`stepForSheet`). The tasks on a sheet are copies from the print: Their topic is always read from `tasks.json` as it is now (`sheetTaskTopics`, `sheetTopic`), so a printed sheet follows material that was moved. Ratings of a goal only count for its current topics (`goalLevels`). When reading in, Claude sees the topics of the goals (`topicIds`), not their notes. If material changes the subject, a goal of the old subject falls away. Ibis does not link new material to a goal itself: The approval message tells Ibis when the topic is not yet at the goal, and Ibis asks the child (`update_goal`). If material leaves a topic that Ibis created, whichever way (moved, other subject, withdrawn, rejected, changed while waiting), one rule applies (`TopicBook.leave`): If content still uses the topic, it stays. If a learning goal or open step hangs on it, it merges into the new topic if that is in the same subject (goals and steps follow), otherwise it stays. Otherwise it is removed, together with the topics that earlier merged into it. Migration v6 only gives the tasks of old worksheets their topic; old goals stay without topics, so with the whole subject.

## An exercise with Ibis in detail

When practising, Claude Code is there the whole time. The user interface decides nothing itself, it is only the face of Ibis.

```
 User interface (Tutor.tsx)            Engine room (infrastructure/ibis/)                   Claude Code
 ┌─────────────────────┐  Answer,     ┌──────────────────────────────┐  «[app] Answer     ┌──────────────────┐
 │ Ibis speech bubbles │  help,       │ PracticeEpisode              │   wrong, accent»   │ Skill            │
 │ Task, input         │ ───────────▶ │  • checks the answer itself  │ ─────────────────▶ │ ibis:practice-   │
 │ Progress, stars     │  question    │  • remembers everything      │                    │ session          │
 │                     │ ◀─────────── │  • sends the view            │ ◀───────────────── │ (+ teach, maths) │
 └─────────────────────┘  View        │ MCP server «ibis» (HTTP)     │  show_task, say,   └──────────────────┘
                                      └──────────────────────────────┘  finish_session …
```

1. «Mit Ibis» (With Ibis) on a step calls `window.ibis.practiceStart(…)`. The engine room starts Claude Code and keeps it open as long as the exercise lasts (`startConversation` in `claude.ts`, format «stream-json»).
2. Claude gets the skill `ibis:practice-session` and only the tools of the MCP server `ibis`. The server runs in the engine room (`infrastructure/ibis/server.ts`), only on this computer and only with a secret key per conversation.
3. Claude calls the tools (`presentation/mcp/practiceTools.ts`, each tool one request): `get_learner` (profile, subjects, tests, last exercises), `list_tasks`, `list_due_words`, `show_task`, `show_variant`, `say`, `show_solution` and `finish_session`. Every call changes at once what you see.
4. You answer. The engine room checks the answer itself (`checkWord`, `checkNumber`) and shows «Richtig» (Correct) or «Noch nicht ganz» (Not quite yet) at once. Then it tells Claude what happened. Claude answers with a tip or the next task.
5. Claude may only show approved tasks, or **variants** of them (same kind, new numbers). `cleanTask` checks variants, just like exercises from the material.
6. At the end, `finish_session` saves the exercise like any other (stars, flashcards, level at most one level different) and a short summary for the parents.
7. If Claude does not answer or Claude Code is missing, the page shows this. You can carry on practising without Ibis, and «Fertig für heute» (Done for today) saves what you have already done.

### The skills

The skills are in the folder `claude-plugin/` (a Claude Code plugin called `ibis`). At the start, the app copies them to `~/.ibis-tutor/claude-plugin/` and gives them to every Claude call with `--plugin-dir`. So nothing has to be installed on the computer.

| Skill | What for |
|---|---|
| `ibis:material` | read photos, PDFs and texts, recognise subject, topic and key words, make exercises from them |
| `ibis:companion` | the tutor next door: greet, plan goals, react to results |
| `ibis:practice-session` | lead an exercise: flow, tools, rules, test mode |
| `ibis:worksheet-check` | read off a filled-in sheet from a photo (without grading it) |
| `ibis:teach` | how to learn well: recall instead of re-reading, spaced practice, just difficult enough |
| `ibis:solve-math-rigorously` | solve and check maths, explain in a child-friendly way, find the first mistake |

`teach` and `solve-math-rigorously` were written by other people (MIT licence). They lie unchanged in `.agents/skills/` and are updated with `npx skills update -p -y`. Where they come from and what the app changes when copying is in `claude-plugin/VENDORED.md`. Claude may only run the Python scripts of `solve-math-rigorously` in the sandbox of Claude Code (`src/main/infrastructure/claude/mathShell.ts`, README "Python for the math scripts").

## The technologies

| Technology | What for | Explained simply |
|---|---|---|
| **Electron** | turns a web page into a real program | Electron packs a browser (Chromium) and Node.js together. This way the app looks like a web page, but it may save files and start other programs. VS Code and Discord are also built with Electron. |
| **React** | builds the user interface | The interface is made of **components**: small building blocks like `<Sidebar>` or `<Practice>` that you put together like Lego. When the data (the **state**) changes, React redraws the affected parts by itself. |
| **TypeScript** | JavaScript with types | You also write down what data looks like, for example «`stars` is a number». If you make a typo, the editor shows it in red before the app even runs. |
| **Vite** | builds and starts the user interface | Vite turns TypeScript and JSX into normal JavaScript that the browser understands. While developing, it reloads changes at once (hot reload). |
| **electron-vite** | Vite for all three parts | One tool builds engine room, bridge and user interface at the same time and starts Electron. |
| **next-yak** | styling | You write normal CSS right next to the component: ``styled.button`…` ``. When building, next-yak turns it into a real CSS file, which is why it is fast. Colours come from the **design tokens** (`theme/tokens.css`), just like in the DM tool. |
| **Claude Code** | the «brain» of Ibis | The app starts `claude -p` with a fixed job and tightly limited tools. When practising, Claude stays open and leads through the whole exercise. Besides that, it reads photos, makes exercises, draws avatars and answers questions. |
| **MCP** | tools for Claude | The Model Context Protocol is a shared language that lets Claude use the tools of other programs. Ibis Tutor offers tools of its own (`show_task`, `say` …), built with `@modelcontextprotocol/sdk` and `zod`, as in Magpie. |
| **Skills** | instructions for Claude | A skill is an instruction in Markdown (`claude-plugin/skills/…/SKILL.md`). Claude reads it before getting started, like you read a recipe before cooking. |
| **Node Test Runner** | automatic tests | `npm test` checks the logic, for example whether «la soeur» counts as right or whether the study plan keeps the daily limit. |

## Rules for data

Five rules apply in the whole code. They replace special cases in single places; whoever builds something new keeps to them.

1. **Only the engine room writes.** The user interface reads files (`data:read`), but never changes a whole file. Every change is a command (`AddSubject`, `FinishPractice`, `MoveMaterial` …) that reads the file fresh. Every file belongs to exactly one lock (`infrastructure/persistence/storage.ts`): content (`practiceLock`: subjects, topics, words, exercises, flashcards, material, inbox), plan (`planLock`: goals, plan, dates, days), profile (`profileLock`, always taken last) and a sheet (`sheetLock`). A subject is removed in only one place (`infrastructure/content/subjects.ts`), together with its topics; that is why no id points to a subject that does not exist.
2. **Origin instead of title.** Every word and every exercise knows the job it came from (`jobId`) and its material (`materialId`). Nothing is looked up by a title. Older folders get the ids once in migration v5.
3. **One source for every piece of information.** Subject, topic, learning goal, key words and status of a material are only in its job (`inbox/<job>.json`). `material.json` only lists what was uploaded. `materialList` puts both together for the pages.
4. **Check when reading.** `readKidFile` checks every file once (`infrastructure/persistence/normalize.ts`): broken entries are dropped, missing fields get their default value, an unusable file gives the empty default. `JsonJobRepository` checks jobs in the same way when reading (a waiting job without an existing subject counts as a job without a subject). After that, no code checks any more whether something is a list.
5. **The reader decides the language.** Messages for the child and parents are `KidError` in German (`domain/KidError.ts`; `presentation/ipc/errors.ts` gives the window their text). Everything else is a bug in the program or a wrong input from Claude: English, for Claude and the log; the window shows «Das hat nicht geklappt …» (That did not work …) for it. An event for Ibis (`IEventLog`, `infrastructure/events/JsonlEventLog.ts`) never throws: the change is already saved.

`test/consistency.test.ts` lets approving, moving, merging, correcting, withdrawing and new exercises run mixed together and checks after every step that the rules hold (every word has a living topic of its subject and knows its job, every material job has exactly one entry …).

## Security

- **Separate worlds:** The user interface runs with `contextIsolation` and `sandbox`. It can only call the functions in `window.ibis`.
- **Everything is checked:** The engine room checks IDs, file names and images. An SVG from Claude is checked with `safeSvg` (no scripts, no links) and only shown as an `<img>`.
- **Parents' lock:**
  - The password is only saved as a **hash** (`scrypt`). That is a fingerprint from which you cannot calculate the password back.
  - Creating children, approving content and changing settings only works after the password. The parents' profile only opens with it.
  - After unlocking, the lock stays open for 15 minutes, and every parents' action extends it.
  - In mode «Erwachsene» (Adults) (`settings.json`) there is no lock and no parents' profile. Adults learn with a profile of their own (`infrastructure/kids/adultProfile.ts`): `settings.json` → `adultProfile` names it, new folders get `kids/default`, older ones keep the profile they used last (migration v3, the others appear again in children's mode). The list of children leaves it out. Approvals run one after the other per profile (`decide` with `locked`). Only the parents may switch the mode, except at the very first start (no profiles yet, no password).
- **Claude on a leash:**
  - Every job has a fixed system prompt, few tools and the child's folder as its place to work. The jobs forbid giving away solutions or asking for private details.
  - Claude sees nothing of the Claude setup of the computer (`--setting-sources project`, `--strict-mcp-config`): no foreign skills, plugins, hooks, MCP servers and no `CLAUDE.md` of the parents.
  - When practising, the engine room decides whether an answer is right, not Claude. The user interface only gets the solution once the task is over.
  - The MCP server only listens on `127.0.0.1` and only with the secret key of the running exercise.
- **Content Security Policy:** In the finished app, the page may only load its own code.

## Architecture rules

`src/main` is split into four layers, one folder each (ADR-001): `domain`, `application`, `infrastructure` and `presentation`. `test/architecture.test.ts` reads the imports of every file in `src/` and checks the rules below. A rule that is only written down is forgotten; a rule in a test fails the moment someone breaks it, person or agent.

| Rule | Test (rule id) | Why |
|---|---|---|
| Every file of the main process lives in a layer. Only the entry point `src/main/index.ts` stays outside. | `main-in-layer` | Its folder says what a file may know. |
| `src/shared` holds only `contracts/` (what window and main process agree on: inputs, settings values, dates) and `views/` (what the window shows). | `shared-in-folder` | Its folder says whether a type is an agreement or a view; the domain keeps its own types. |
| The domain imports no `node:*` module (with or without the prefix) and no `electron`. | `domain-no-io` | The domain holds the rules only. Without files and Electron it runs and is tested anywhere. |
| The domain imports nothing from another layer, from old `src/main` code or from `src/shared`. | `domain-no-layers` | The domain is the centre. A change outside can never break a rule. |
| The application imports only the domain, itself and `src/shared`: no `node:*` module and not `electron`. | `application-inward` | Use cases name what they need as interfaces in `application/abstractions/`. Files, Claude and IPC are plugged in from outside, so handlers can be tested with fakes. |
| Infrastructure imports nothing from presentation, the entry point, the preload or the renderer. | `infrastructure-no-presentation` | Infrastructure does what the application asks for. It never calls the entry points. |
| Presentation imports only the mediator (`application/abstractions/Mediator.ts`), command and query types (`application/<aggregate>/commands\|queries/…`), `src/shared/contracts`, `src/shared/views` and itself. From a use case file it names only the request type, never a `…Handler`, never the default export (`import H from`, `{ default as H }`) and never the whole module (`import * as`, `import()`). `presentation/compositionRoot.ts` is the one exception: it wires all layers together and is the only place that names a handler. | `presentation-mediator-only` | IPC channels and MCP tools only send requests to the mediator. So nobody can skip the checks, the parents' password, the lock or the event (ADR-002). |
| The renderer imports from outside `src/renderer` only `src/shared/contracts` and `src/shared/views`. | `renderer-contracts-only` | The window only displays. It sees data as contracts and view models, never the code behind them. |
| `src/shared` imports nothing from `src/main`, `src/preload` or `src/renderer`. | `shared-standalone` | Shared code is used by the window and the main process alike, so it may not pull either side in. |
| Every use case in `application/<aggregate>/commands/<X>` exports `XCommand` and `XCommandHandler`; in `queries/<X>` it exports `XQuery` and `XQueryHandler`. `XCommand.schema` is a zod schema, and `XCommand.name` is `X`. | "use cases follow the naming conventions" | One name leads to the request, its handler and its check. The Validation behavior needs the schema (ADR-002). |
| Every class that implements `IDomainEventHandler` lives in `application/<aggregate>/eventHandlers/`, and every file there implements it. | "domain event handlers live in application/<aggregate>/eventHandlers/" | What follows an event is found in one place per aggregate, next to its commands and queries (ADR-003). |

**Where does new code go?** A new use case is a file `application/<aggregate>/commands/<UseCase>.ts` (or `queries/`), or a folder `<UseCase>/` with `<UseCase>.ts`. Build the request type with `defineCommand` or `defineQuery` from `application/abstractions/Mediator.ts`, so it carries its name, kind and zod schema. Rules and domain events go into the aggregate in `domain/` (base class `Entity`, `raise`, `takeEvents`, ADR-003). What another aggregate does when an event happens is a domain event handler in `application/<aggregate>/eventHandlers/`, registered in the composition root. Reading and writing files, calling Claude and so on go into `infrastructure/`, behind an interface in `application/abstractions/`. IPC channels and MCP tools go into `presentation/`.

**The exception list.** `test/architecture/exceptions.ts` is empty: every file keeps every rule. Should old code ever have to break a rule for a while, it is listed there, per rule, one line per file that still breaks it. An entry is always the file, never the import target, so it cannot excuse another file. This list may only shrink:

- When code moves into a layer, remove its entry. The test fails on an entry that no longer breaks its rule ("remove it from the exception list"), so the list cannot hold dead entries.
- New code never gets an entry. A new file that breaks a rule fails the test with the file, the import, the rule and why, even when an old file imports the same target.
- The test does not compare the list against `main` (git in tests is fragile). A growing list shows up in the diff of the pull request; the review rejects it.

**How the test works.** `test/architecture/imports.ts` is a small text scanner, not the TypeScript compiler (TypeScript 7 has no stable JS API). It masks comments, strings and regular expressions first, then finds `import … from`, `import type`, `export … from`, `import "x"` and `import("x")`, multi-line too. `import type` counts: a type is a dependency as well. Fixtures in `test/fixtures/architecture/` prove that every rule catches its violation and that the convention check fails a broken use case, so no rule can pass by accident. Run it alone with `node --test --env-file=test/test.env test/architecture.test.ts`.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/main/index.ts` | The entry point: plugs Electron (window, folder dialog, PDF printer, updater engine, tools engine) into the composition root, registers the channels, and starts the app. |
| `src/main/domain` | Aggregates and their rules (`goals`, `topics`, `practice`, `progress`, `kids/KidProfile`), the saved shapes per area (`*/types.ts`: profile, subjects, sessions, words and tasks, material and jobs, worksheets), domain events per area (`kids`, `subjects`, `material`, `worksheets` …), `KidError`, `svg.ts` (`safeSvg`). No IO. |
| `src/main/application` | `abstractions/` (the interfaces: repositories, `IKidStore`, `ISettings`, `IDataFolderLocation`, `IJobs`, `IIbisSessions`, `IWindow` …), `behaviors/`, and one folder per area with `commands/` and `queries/` (and `eventHandlers/` where something follows a domain event): `goals`, `topics`, `practice`, `jobs`, `kids`, `parents`, `settings`, `updates`, `setup`, `subjects`, `material`, `worksheets`, `ibis`. |
| `src/main/infrastructure` | Files (`persistence/`: `storage.ts`, `location.ts`, `DataFolder.ts`, `migrations/`), settings, the parents' password, kids, content, material, worksheets, jobs (`JobRunner`), Claude (`claude/`), Ibis' conversations and its MCP server (`ibis/`, `IbisSessions.ts`), updates, setting up Claude Code (`setup/`), events (`JsonlEventLog`, `eventText.ts`, `learning.ts`), and Electron (`electron/ElectronShell.ts`: window, smoke test, dialog, PDF, opening files). |
| `src/main/presentation` | `ipc/*Channels.ts` (one request per channel), `mcp/` (Ibis' tools, one request per tool), `compositionRoot.ts` (wires everything, `startApp`, `stopApp`). |
| `src/shared/contracts`, `src/shared/views` | Inputs and values both sides agree on; what the window shows. A view that has the same shape as a domain type is written twice (shared code may not import the main process); `test/viewsFitDomain.ts` makes `npm run typecheck` fail when they drift. Application and infrastructure use the domain types. |

## Mediator and behaviors

Everything the window and Ibis do runs through the mediator (ADR-002, ADR-003). Every IPC channel (`presentation/ipc/*Channels.ts`, registered by `registerChannels` in the composition root) and every MCP tool (`presentation/mcp/talkTools.ts`, `practiceTools.ts`) only builds a command or query and sends it with `mediatorFor(actor)`: the window as the kid, the tools as Ibis. An MCP tool sends the kid and the secret token of its conversation along; the handler finds the running talk or practice by it (`IIbisSessions.talk`/`practice`) and refuses a token of another kid. Infrastructure that runs on its own (Ibis' conversations, a checked worksheet) sends through `infrastructure/system/mediator.ts`, which the composition root plugs in. The actor (kid, Ibis, app) goes with the request (`infrastructure/actor/AsyncActorContext.ts`); no use case takes it as a parameter.

```
 IPC channel / MCP tool ──▶ mediatorFor(actor).send(AddGoalCommand, input)
   RequestLogging  logs name and time, logs bugs, a RuleError becomes German (kid, app) or English (Ibis)
   DataFolder      folder missing: nothing runs; folder moving: no command runs (folder "none": runs anyway)
   Validation      the zod schema of the command: clips and defaults like the window always did
   Authorization   access "parents": only from the window, with the parents' lock open (ParentsLock);
                   a function decides by the input or IAccessContext (first start, a password, an update ready)
   UnitOfWork      per kid: content lock (when the command changes content), then plan lock, then profile lock
                   (when the command changes the profile);
                   handler ─▶ domain event handlers for its events (another aggregate follows, e.g. goals follow TopicMerged)
                   ─▶ save the changed files (each atomic; topics before goals) ─▶ after-commit event handlers (content follows)
                   ─▶ write the domain events (none for Ibis)
                   unitOfWork false: no locks here; the handler hands the work to a store or the job runner
                   that locks itself, or to Ibis' host, which sends commands of its own
   Handler         application/<aggregate>/commands|queries, against the repositories and the other abstractions
```

- **Domain**: `domain/goals/` holds `Goal`, `PlanStep` and `GoalBook` (a kid's goals, steps and appointments, and the changes that span them); `domain/topics/` holds `Topic` and `TopicBook`. They raise the domain events (`events.ts`); `infrastructure/events/eventText.ts` turns each into the one English sentence Ibis reads.
- **Domain event handlers**: an `IDomainEventHandler` (`handle(kidId, event)`, in `application/<aggregate>/eventHandlers/`) lets another aggregate follow an event in the same command; the composition root registers them. There are two kinds: a handler that changes another participant (goals follow `TopicMerged`) runs before the save, so both are saved together and a throw saves nothing; a handler with `afterCommit` writes content that is no aggregate yet (words, tasks, jobs: `ITopicContent`) and runs after topics and goals are saved. It is best effort: a failure is only logged, there is no retry and it must not raise events, so the merge stays saved and the old id still leads to the new topic through `mergedInto`.
- **Repository**: `JsonGoalRepository` reads `goals.json`, `plan.json` and `appointments.json` as one `GoalBook`. Inside a command it hands out the same book every time and writes only the files that changed; a query gets a fresh copy (`read`). A handler that throws saves nothing and writes no events. Each file is written atomically, but the files are written one after the other: a save that fails partway can leave the files already written (as before the move).
- **Locks**: the UnitOfWork takes the same locks as the stores that lock themselves (`storage.practiceLock`, `planLock`, `profileLock`), so they never write the same files at the same time. The locks are not re-entrant: a handler never sends another request. A request whose work locks itself (the job runner, material, subjects) or sends commands (Ibis' host) has `unitOfWork: false`.
- **Goals at start and from Ibis' forms**: `SyncAppointments` (every future exam gets a goal and a first plan, `ExamPlannedByRule`), `SetDayTimes` and `SetTopicLevels` (the answers of Ibis' planning forms).
- **Practice**: `domain/practice/Practice.ts` is one running practice, alone or with Ibis. It holds the tasks and every try and owns the rules both ways share: the check (`checkAnswer.ts`), tries (alone 2, with Ibis 3, a practice test 1), stars, «right on the first try», the mistake tag, the level in mixed (`nextDifficulty`) and the flashcard that comes back once. `domain/progress` holds what the child collects: stars, streak and badges (`Progress`, also used by `storage.addStars`), the flashcard boxes and the subject level rule. The commands `StartPractice`, `SubmitAnswer`, `NextTask` and `FinishPractice` (`application/practice`) are the only way to start, answer and end a practice; the window sends only what the child does (`practice:*` channels). The running practices live in memory with a copy for a crash (`infrastructure/practice/FileRunningPractices.ts`: `tutor/alone.json`, `tutor/current.json`). The Ibis episode (`infrastructure/ibis/practice.ts`) registers its practice there, sends the child's answers as `SubmitAnswer` and the end as `FinishPractice` (actor app). `FinishPractice` takes the content, plan and profile locks (`profileLock: true`): session, stars, flashcards, level and the plan step are saved together. `StartPractice`, `SubmitAnswer` and `NextTask` raise no event: Ibis hears about a practice alone when it ends (`PracticeFinished`).
- **Jobs**: `DecideJob` (the parents, `inbox:decide`) and `ApproveJob` (adults approve their own material, actor app) share `application/jobs/decide.ts`: the subject, the topic through the `TopicBook`, the words and tasks into practising (`IJobContent`) and the events `MaterialApproved` and `MaterialNotForGoal`. Running Claude stays outside the mediator: `infrastructure/jobs/JobRunner.ts` reads material, makes exercises, checks returned sheets and resumes jobs after a crash, through `IClaudeRunner` (`infrastructure/claude/CliClaudeRunner.ts`); the composition root builds it and gives it `ApproveJob` for the adults' approval.
- **Tests**: handlers run against in-memory fakes (`test/fakes/goals.ts`, `test/fakes/practice.ts`, `test/goalHandlers.test.ts`, `test/practiceHandlers.test.ts`, `test/jobHandlers.test.ts`), each behavior on its own (`test/behaviors.test.ts`), the domain and the event sentences in `test/goalDomain.test.ts` and `test/topicDomain.test.ts`, the topic use cases in `test/topicHandlers.test.ts`. `test/writingHandlersRaiseEvents.test.ts` runs every command once and fails when one raises no event (except the steps inside a running practice, its `SILENT` list, ADR-005, and the commands outside the kid's learning, its `QUIET` list, ADR-006). The handlers of kids, settings, material and Ibis' requests are tested in `test/appHandlers.test.ts`. The practice and progress rules are tested without UI in `test/practiceDomain.test.ts` and `test/progressDomain.test.ts`. Infrastructure that tells Ibis something on its own (a job read material, a worksheet was checked, a practice was interrupted) writes a typed event with `eventLog.tell`, never a free text.
