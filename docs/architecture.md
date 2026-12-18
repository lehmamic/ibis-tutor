# Architecture of Ibis Tutor

This document describes the code as it is today. The reasons for the structure are the decisions in [`docs/adr/`](adr/index.md); the terms of the learning model are defined in [`GLOSSARY.md`](../GLOSSARY.md).

In short: `src/main` has four layers, every IPC channel and MCP tool sends its request to one mediator, and domain events tell Ibis what happened. A test checks the layer rules ([Architecture rules](#architecture-rules)); [Where things are](#where-things-are) lists the folders.

Reading guide:

| If you want to … | Read |
|---|---|
| understand the parts of the app | [Overview](#overview), [Layers](#layers) |
| add a use case, a tool or a channel | [Mediator and behaviors](#mediator-and-behaviors), [Architecture rules](#architecture-rules) |
| know which check guards a rule | [Rule → check](#rule--check) |
| change a file in the data folder | [Rules for data](#rules-for-data), [Repository](#repository) |
| change how Ibis talks, plans or practises | [Ibis](#ibis) |
| follow material from upload to exercise | [Material pipeline](#material-pipeline), [Subjects and topics](#subjects-and-topics) |
| check security, logging or startup | [Security](#security), [Logging](#logging), [Startup](#startup) |

Terms: a `Goal` is an exam (a goal with a date) or a plan without exam; this document says **goal** where both are meant. The German UI strings are quoted in «» with an English gloss.

## Overview

```mermaid
flowchart LR
  R["Renderer (React)<br/>pages, windows,<br/>practice, plan …"] -- "window.ibis" --> P["Preload<br/>only these functions"]
  P --> M["Main process (Electron)<br/>checks, saves,<br/>parents' lock,<br/>starts Claude jobs"]
  M -- "jobs, conversations" --> C["Claude Code (Ibis)<br/>reads photos,<br/>makes exercises,<br/>answers"]
  C -- "MCP server ibis" --> M
  M --> D[("~/.ibis-tutor/kids/&lt;id&gt;/*.json")]
```

| Part | Folder | Responsibility |
|---|---|---|
| Renderer | `src/renderer` | The user interface. The child looks at pages and starts actions there. |
| Preload | `src/preload` | The only way from the renderer to the main process: the functions in `window.ibis`. Nothing else reaches the main process. |
| Main process | `src/main` | Checks input, saves files, holds the parents' lock and runs Claude. |
| Claude Code (Ibis) | started by the main process | The tutor in the Ibis column on the right of every page. It accompanies the child through the whole session: plans exams and the plan with the child, decides during practice what comes next and asks afterwards how it went. Through the **MCP server** `ibis` it changes what the renderer shows. It also runs single jobs, for example «Read this photo and make exercises from it». |
| Data folder | `~/.ibis-tutor` | Everything is stored there as files. At start the app first migrates them to the newest format (migrations, see `README.md`). |

## Layers

`src/main` is split into four layers, one folder each (ADR-001). Dependencies point inward only.

| Layer | Holds | May import |
|---|---|---|
| `domain` | Aggregates, rules, domain events. No IO. | Nothing outside the domain. |
| `application` | Use cases (`<aggregate>/commands\|queries/<UseCase>`), domain event handlers, `abstractions/`, `behaviors/` | The domain, itself and `src/shared`. |
| `infrastructure` | Files, Claude, PDF, updates, Electron | Everything except presentation, the entry point, the preload and the renderer. |
| `presentation` | IPC channels, MCP tools, the composition root | The mediator, request types, `src/shared/contracts`, `src/shared/views` and itself. |

The exact rules and their tests are in [Architecture rules](#architecture-rules).

### Where things are

| Folder | Contents |
|---|---|
| `src/main/index.ts` | The entry point. Plugs Electron (window, folder dialog, PDF printer, updater engine, tools engine) into the composition root, registers the channels and starts the app. |
| `src/main/domain` | Aggregates and their rules: `goals`, `topics`, `subjects`, `content`, `material`, `worksheets`, `practice`, `progress`, `records` (learning records), `workspace` (missions, glossary, source notes, notes), `representations` (figure templates), `kids/KidProfile`.<br>The saved shapes per area (`*/types.ts`: profile, subjects, sessions, words and tasks, material and jobs, worksheets).<br>Domain events per area (`kids`, `subjects`, `material`, `worksheets` …).<br>`feedback/issueUrl.ts`: the prefilled GitHub issue URL and its limits.<br>`KidError`, `svg.ts` (`safeSvg`).<br>No IO. |
| `src/main/application` | `abstractions/`: the interfaces (repositories, `IKidStore`, `ISettings`, `IDataFolderLocation`, `IJobs`, `IAgentWork`, `IIbisSessions`, `IWindow` …).<br>`behaviors/`.<br>One folder per area with `commands/` and `queries/`, and `eventHandlers/` where something follows a domain event: `goals`, `topics`, `practice`, `jobs`, `kids`, `parents`, `settings`, `updates`, `setup`, `subjects`, `content`, `material`, `worksheets`, `ibis`, `records`, `workspace`, `logging`, `feedback`.<br>`conversation/`: the module «Gespräch» that runs Ibis' talks and practices through ports (ADR-026).<br>Each `Get…Prompt` query builds its agent order (`AgentOrder`); shared order sentences are in `content/orderRules.ts`.<br>`schemas.ts`: the shared zod helpers of the input schemas ([Input validation](#input-validation)).<br>`feedback` reports from the app as a GitHub issue and raises no domain events (ADR-013). |
| `src/main/infrastructure` | Files: `persistence/` (`storage.ts`, `location.ts`, `DataFolder.ts`, `migrations/`).<br>Settings, the parents' password, kids, content, material, worksheets.<br>Agent work for jobs and avatars (`jobs/AgentWork.ts`, `pdfPages.ts`), the agent adapters (`agents/`; Claude Code in `agents/claude/`: `ClaudeAgent.ts` behind `IAgent`; Antigravity in `agents/antigravity/`, ADR-034; Codex in `agents/codex/`, ADR-037; what they share in `agents/shared/`, with the wording of the orders in `agentWording.ts`; the roster that chooses between them in `agents/roster/`, ADR-035; the setup of each agent behind `IAgentSetup`, next to its adapter, ADR-032).<br>Ibis' MCP server, the transcript file and the wiring of the conversations (`ibis/`, `IbisServer.ts`, `FileTranscript.ts`, `IbisSessions.ts`); Ibis' journal (`ibis/FileJournal.ts`).<br>Updates; the jobs that set up the agents (`setup/SetupJobs.ts`, `AgentSetups.ts`) and Python (`setup/PythonSetup.ts`).<br>Events (`JsonlEventLog`, `eventFile.ts`).<br>Feedback (`feedback/`: files in the config folder, the capture in memory).<br>Electron: `electron/ElectronShell.ts` (window, smoke test, dialog, PDF, opening files, clipboard, opening the GitHub issue page), `electron/appMenu.ts` (the native menu) and `electron/PictureScaler.ts` (scales a returned photo for the result view, behind `IPictureScaler`). |
| `src/main/presentation` | `ipc/*Channels.ts`: one request per channel.<br>`mcp/`: Ibis' tools, one request per tool: `talkTools.ts` (talk, with the subject workspace tools), `practiceTools.ts` (practice), `jobTools.ts` (the representation library for a material job), `ibisTools.ts` (picks the list for the kind of conversation), `toolMaker.ts` (registers a tool and turns its error into a tool error).<br>`jobs/JobWorker.ts`: the driver of background jobs (ADR-016).<br>`startup/Startup.ts`: the driver of the start (see [Startup](#startup)).<br>`startup/KidGate.ts`: holds back a kid's requests until that kid is prepared at start.<br>`handlers/`: the registration lists of Ibis' and the subject workspace's handlers, part of the composition root.<br>`compositionRoot.ts`: wires everything and registers every handler; builds the `Startup` driver behind `startApp`, and `stopApp`. |
| `src/shared/contracts`, `src/shared/views` | Inputs and values both sides agree on; what the window shows.<br>A view with the same shape as a domain type is written twice, because shared code may not import the main process. `test/viewsFitDomain.ts` makes `npm run typecheck` fail when they drift.<br>Application and infrastructure use the domain types. |

## Mediator and behaviors

Everything the window and Ibis do runs through the mediator (ADR-002, ADR-003). Senders only build a request; the behaviors do validation, authorization, locking, saving and events in one place.

### Senders

- Every IPC channel (`presentation/ipc/*Channels.ts`, registered by `registerChannels` in the composition root) and every MCP tool (`presentation/mcp/talkTools.ts`, `practiceTools.ts`, `jobTools.ts`) only builds a command or query and sends it with `mediatorFor(actor)`.
- The window sends as the kid; the tools send as Ibis.
- An MCP tool sends the kid and the secret token of its conversation along.
- The Authorization behavior refuses every request from Ibis whose token belongs to no live talk or practice of that kid (`IIbisSessions.isLive`).
  Why: a conversation that has ended changes nothing.
- A handler that needs the episode finds it by the token (`IIbisSessions.talk`/`practice`).
- Only presentation sends requests (ADR-016). Code that starts use cases is a driving adapter and lives in `presentation`: the channels, the tools, the start-up routine and the job worker (`presentation/jobs/JobWorker.ts`).
- Infrastructure is driven: it implements ports of the application and never knows the mediator. The Ibis conversation (`application/conversation/`) reaches Claude only through ports; `IbisHost` hands finished talk events to a callback, and the composition root sends them as `HandOverIbisEvents`.
- The actor (kid, Ibis, app) travels with the request (`infrastructure/actor/AsyncActorContext.ts`). No use case takes it as a parameter.

### Input validation

- The MCP tools take their zod shapes from the commands and queries (`addGoalArgs`, `planGoalArgs`, `showTaskArgs`, `startPracticeArgs` …).
  Why: the tool and the command check the same input, so every limit exists once.
- Every input check lives in the schema, not in the handler: length, clipping, empty, count, format, range and defaults.
- The handler gets the checked values and uses them as they are.
- An MCP tool shows Claude every limit of its shape: `maxLength`, `minLength`, `maxItems`, `enum`, `minimum`, `maximum`, `default` and `format` reach the tool's JSON schema (`test/talk.test.ts`).
- Every limit exists once: a limit the domain needs too comes from the domain (`STEP_MINUTES` in `domain/goals/stepMinutes.ts`) or from the module that uses it (`MAX_TASKS` in `application/ibis/library.ts`).
- ESLint fails on an input check inside a `…Handler` class: `clip(`, `.trim()`, `.test(` with a regex literal or on `input.…`/`args.…`, `Math.min`/`Math.max` on `input.…`/`args.…`, and `input.x || <literal>` or `?? <literal>` ([Rule → check](#rule--check)).
  The rule does not see a destructured parameter or a helper module that a handler calls; the review checks those (`REVIEW.md`).
- A check whose message is for the kid (a photo that is too big, too many files, a text that is too short, an unknown week day) marks its issue with `forKid(message)` or `kidIssue(ctx, message)`. The Validation behavior turns it into a `KidError` with that message.
- Every other issue stays an English error for Claude.
- The handler only checks what needs the saved state (a sheet that is gone, a step already done).
- The IPC channels hand the window's values on unchecked (`sendFromWindow`); the schema checks them.

The shared helpers in `application/schemas.ts` come in two kinds:

| Kind | Helpers | Behaviour | Why |
|---|---|---|---|
| Required fields (an id, a title, a kind) | `requiredText`, `strictOneOf`, `boundedList` | A missing, empty or unknown value is refused; `boundedList` refuses a value that is not a list, clips and drops empty items, then refuses more items than its limit. | Claude gets an error it can fix instead of a guessed default. |
| Optional fields | `text`, `optionalText`, `filledText`, `textOr` (with a default), `list`, `optionalList`, `filledList`, `oneOf`, `optionalDate`, `count` | A bad value is clipped, dropped or replaced by the default. Each carries its JSON type and limit (`meta`). | Claude still sees strings, lists, enums and their limits. |

- A field whose check is shared by several schemas has its own schema next to its area: `topicId` (`application/topics/topicId.ts`), `avatar` and `avatarOrDefault` (`application/kids/avatarSchema.ts`).
- An MCP tool parses its arguments with the shape and sends the result to the mediator, which parses it again. A transform therefore accepts its own output (`clip` of a clipped text is the same text).

### Pipeline

```
 IPC channel / MCP tool ──▶ mediatorFor(actor).send(AddGoalCommand, input)
   RequestLogging ─▶ DataFolder ─▶ Validation ─▶ Authorization ─▶ UnitOfWork ─▶ Handler
```

| Behavior | What it does |
|---|---|
| RequestLogging | Logs name and time, logs bugs. A RuleError becomes German (kid, app) or English (Ibis). |
| DataFolder | Folder missing: nothing runs. Folder moving: no command runs. Folder "none": runs anyway. |
| Validation | Applies the zod schema of the command: clips, defaults and refuses, so the handler checks no input. |
| Authorization | Access "parents": only from the window, with the parents' lock open (ParentsLock); it keeps the lock open.<br>"parentsQuiet": checks the same but does not keep the lock open (live log reading).<br>A function decides by the input or `IAccessContext` (first start, a password, an update ready).<br>From Ibis: only with the token of a live conversation of that kid. |
| UnitOfWork | Per kid: content lock (when the command changes content), then plan lock, then profile lock (when the command changes the profile).<br>Then: handler ─▶ domain event handlers for its events (another aggregate follows, e.g. goals follow TopicMerged) ─▶ save the changed files (each atomic; topics before goals) ─▶ after-commit event handlers (content follows) ─▶ write the domain events (none for Ibis).<br>`unitOfWork: false`: only commands in `application/ibis/commands`, each with a "// Why no UnitOfWork:" comment. They change only Ibis' panel or Ibis' journal; some come from the window (KidSays, OpenIbis, SetIbisPage), not from Ibis. |
| Handler | `application/<aggregate>/commands\|queries`, against the repositories and the other abstractions. |

### Domain

- `domain/goals/` holds `Goal`, `PlanStep` and `GoalBook`: a kid's goals, steps and appointments, and the changes that span them.
- `domain/topics/` holds `Topic` and `TopicBook`.
- `domain/subjects/SubjectList.ts` holds the kid's subjects: a name only once, the colour and the material count.
- `domain/material/MaterialEntry.ts` holds one material with its job (who may correct it when; subject and topic by id or by name) and `MaterialJob` (queued, retried, approved, rejected).
- `domain/worksheets/Worksheet.ts` holds one sheet: 4 to `SHEET_TASKS.max` (60) words and tasks, marked printed, given back once, read, checked, an unsure item clarified or typed by the child (`correctReading`), photos added for missing tasks (`addPages`, `readAdded`), removed only while no job reads it (`ensureRemovable`). A sheet has two PDFs: `<id>.pdf` and `<id>-solutions.pdf`; `OpenWorksheet` renders a missing one on demand.
- The aggregates raise the domain events (`events.ts`). `application/conversation/eventText.ts` turns each into the one English sentence Ibis reads; `JsonlEventLog` gets it from the composition root.

Rules without an aggregate of their own live in the domain too, each once:

| Rule | Location |
|---|---|
| Stumbling blocks of a topic: the label of an answer, forming (3 times on 2 days), overcoming (5 right in a row), stuck, and the blocks of approved sheets | `domain/methods/stumblingBlocks.ts`; the answers and sheets of each topic come from `application/methods/topicBlocks.ts` |
| Learning record suggestions when a practice ends: misconception corrected, prior knowledge, understood, supersede (a `wobbling` record that replaces the secure one), lesson | `domain/records/suggestions.ts`; computed in `application/records/suggestionsAtFinish.ts` |
| Topic scopes, with `subjectScope` for the live topics of a subject | `domain/topics/scope.ts` |
| The task that asks for a word | `domain/content/pick.ts` |
| A new kid's profile with its defaults (the id from `IIdGenerator`, the time from `IClock`) | `KidProfile.create` |

### Domain event handlers

- An `IDomainEventHandler` (`handle(kidId, event)`, in `application/<aggregate>/eventHandlers/`) lets another aggregate follow an event in the same command.
- The composition root registers them.
- Handlers that raise events run in further rounds before the save. After `MAX_HANDLER_ROUNDS` (10) rounds the command fails.

| Kind | Runs | Example | Failure |
|---|---|---|---|
| Changes another participant | Before the save, so all are saved together. | Goals, words, tasks and jobs follow `TopicMerged`: `GoalsFollowTopicMerge`, `ContentFollowsTopicMerge`. | A throw saves nothing. |
| `afterCommit` | After the save. Best effort. | Only `StartQueuedJob`, which starts a job once it is on disk. | Only logged, no retry. It must not raise events: one that does makes the command fail after the save, and the command's events are not written to `events.jsonl`. |

### Repository

Each aggregate has one repository. It is the only writer of its files; the convention test checks every kid file.

Repositories take part in the unit of work in this order:

1. subjects
2. topics
3. goals
4. day times
5. sessions
6. progress
7. learning states
8. content
9. the subject workspace (missions, glossary, source notes, notes, learning records)
10. the uploaded material files
11. the worksheet files
12. material
13. jobs
14. worksheets
15. running practices
16. the `AfterCommitQueue`

Why this order:

| Order | Why |
|---|---|
| Subjects first | A new subject is on disk before a topic or job points to it. |
| Sessions before progress | Stars never exist without their session. |
| Sessions before worksheets | A checked sheet never points to a missing session file. |
| Progress and learning states before running practices and worksheets | A practice leaves `tutor/*.json`, and a sheet counts as checked, only once the answers are saved. |
| Content after topics and before jobs | An approved job never exists without its words and tasks, and they never point to a topic that is not saved. |
| Content before material | A withdraw cut off between the two leaves the entry with its content already gone and can simply run again. |
| Material before jobs | An entry whose job was not saved shows as failed. A job without its entry cannot find its files. |
| Jobs before worksheets | A crash in between leaves a returned sheet without its job, and the kid gives it back again. |

**Files that are not JSON.** They have an owner too:

| Owner | Files |
|---|---|
| `FileMaterialStore` | `material/`, the uploads |
| `FileWorksheets` | `worksheets/<id>.pdf` (the printed sheet), `worksheets/<id>-scan.<ext>` (the returned photo) |

- A command only adds them (`addUpload`, `addPdf`, `addScan`). The name comes back at once; the PDF is rendered in the handler.
- The bytes are written at commit, each before the JSON that points to it: uploads before the material entry, PDF and photo before the sheet and the check job.
- A command that fails before its save leaves no file. One that fails after them can leave a file nothing points to; there is no rollback.
- Opening the new PDF and telling the window about a composed sheet run through the `AfterCommitQueue`. Why: nothing opens a file that is not written.

**Day times, sessions, learning states.** Day times (`JsonDayTimesRepository`, `days.json`), sessions (`JsonSessionRepository`, the only writer of `sessions/`) learning states (`JsonLearningStateRepository`, `learning.json`) self-ratings (`JsonSelfRatingRepository`, `ratings.json`) lessons (`JsonLessonRepository`, `lessons.json`) reference sheets (`JsonReferenceRepository`, `references.json`) and own pictures (`JsonAvatarRepository`, `avatars.json`) are participants like the others. `FileSheetPrinter` holds a printed PDF until the commit and is the only writer of `prints/`.

- A practice or a checked sheet adds its session with `ISessionRepository.add`, which gives the file name at once and writes it at commit.
- A clarified worksheet item is counted by the session itself (`SessionRecord.clarify`).

**A finish can run twice.** A finish cut off before the running practices were saved can run again and counts nothing twice:

- The practice's session file is named after its start (`Practice.sessionId`), so the second finish overwrites the same file.
- Progress remembers the last sessions it counted (`countedSessions`).
- Each learning state keeps the session or sheet that changed it last (`session`).

**Content.** `JsonContentRepository` holds `words.json` and `tasks.json` as one `ContentBook`. A command that throws after changing content leaves it unchanged on disk.

**The `AfterCommitQueue` (`IAfterCommit`).** It holds what Ibis' panel and conversation must hear only after a save: the start of a practice (`beginPractice`), its end (`finished`) and an answered form (`formAnswered`).

- It commits nothing itself. The unit of work flushes it after the files and the command's events are written, so the next talk learns about the end through `events.jsonl`.
- A failed save drops its entries. Why: the kid never sees an end screen with stars that were not saved.
- A failing step is only logged.
- Answer notes and the shown task are told at once; the next turn repairs them.
- When a command fails before its save, `FileRunningPractices` forgets the practices it touched, so the next load reads what is on disk.
- A failed write of `tutor/alone.json` or `tutor/current.json` makes `FileRunningPractices.commit` reject, so the command fails and the practice is forgotten in memory as above. Why: a practice that is not on disk would not survive a crash.

**Goals.** `JsonGoalRepository` reads `goals.json`, `plan.json` and `appointments.json` as one `GoalBook`.

**New kids.** A new kid's `profile.json` and `subjects.json` are written by their repositories' `create`, because a kid that does not exist yet has no unit of work. `appointments.json` is first written by its first appointment.

**Jobs.**

- `JsonJobRepository` hands out the same `MaterialJob` for the same id inside a command (`load`, `loadAll`), so a job changed twice is saved once.
- `loadAll` also returns the jobs the command added; `JsonWorksheetRepository.listOpen` returns the sheets the command added or changed. Why: a rule asked inside a command sees its state.
- An open job whose subject is gone asks for a subject again (`withKnownSubject` in `domain/material/jobSubject.ts`).
- Inside a command (`load`, `loadAll`) the job repository gets the subjects through `JsonSubjectRepository.current`: the subjects of the running command when it loaded them, else the file. Queries get the saved subjects (`read`).

**Commands and queries see different state.**

- Only the command that owns the open state sees it. Queries (`read`, `readAll`, `list`) read the files. Why: a screen never shows a change that a running command may still roll back.
- Inside a command a repository hands out the same book every time and writes only the files that changed; a query gets a fresh copy (`read`).
- A handler that throws saves nothing and writes no events.
- Each file is written atomically, but the files are written one after the other: a save that fails partway can leave the files already written (as before the move).

### Unit of work and locks

- The UnitOfWork takes the same locks as the stores that lock themselves (`storage.practiceLock`, `planLock`, `profileLock`), so they never write the same files at the same time.
- The events lock is the innermost one: no other lock is taken while holding it.
- The locks are not re-entrant: a handler never sends another request.
- Subject and material commands take the content lock.
- The worksheet commands save under the plan lock; `RecordWorksheetCheck` and `ClarifyWorksheetItem` also take the profile lock (stars).

Events:

- Every command runs in the unit of work and raises its events there.
- The events of a command Ibis sends are not written (no news for Ibis).
- Exception: commands marked `ibisNews` that end or replace a practice (`FinishSession`, `StartIbisPractice`, `StartPracticeFromTalk`, `ActInPractice`). Why: the next talk hears about the saved session and the ticked-off step.
- Outside the unit of work only the Ibis conversation writes events (`events.tell` in `application/conversation/IbisHost.ts`, `events.requeue` in `transcriptRules.ts`, ADR-009). The convention test checks this.

Commands without a unit of work (ADR-006):

- Only the commands in `application/ibis/commands` may skip it (`unitOfWork: false`), each with a `// Why no UnitOfWork: …` comment.
- They may do so only when they change nothing but Ibis' panel, Ibis' own journal or the events Ibis has got (`HandOverIbisEvents`, under the events lock).
- Some of them come from the window (`KidSays`, `OpenIbis`, `SetIbisPage`) or from the app (`HandOverIbisEvents`), not from Ibis.
- Every Ibis command that changes a practice, the plan or a worksheet runs in the unit of work.

### Goals at start and from Ibis' forms

`prepareKids` in `presentation/startup/Startup.ts` sends, once per kid and as the app:

| Request | Effect |
|---|---|
| `SyncAppointments` | Every future exam gets a goal and a first plan (`ExamPlannedByRule`); future homework gets its step; past exam goals are closed. |
| `FinishPractice` with `recovered: true` for `ibis` and `alone` | Practices a crash left open are saved as recovered. Without an open practice it does nothing. |

- Each is its own request with its own unit of work and its own error log. Why: one failing step neither blocks nor repeats the others.
- `SetDayTimes` and `SetTopicLevels` are the answers of Ibis' planning forms.

### Practice

`domain/practice/Practice.ts` is one running practice, alone or with Ibis. It holds the tasks and every try, and owns the rules both ways share:

- the check (`checkAnswer.ts`);
- tries: alone 2, with Ibis 3, a practice test 1;
- stars and «right on the first try»;
- the mistake tag;
- the missed word or task that comes back once, after three others.

Choices:

- When a task is shown, its answers to choose from are mixed (`domain/content/shuffleChoices.ts`). Why: Claude nearly always puts the right one first.
- The run keeps that order, so Ibis, the window and a restore after a crash see the same.
- A worksheet mixes them once in `Worksheet.create` and stores them, so the printed sheet, its solutions and the photo check agree.

`domain/progress` holds what the child collects: stars, streak and badges (`Progress`).

Practising alone:

- The commands `StartPractice`, `SubmitAnswer`, `NextTask` and `FinishPractice` (`application/practice`) start, answer and end a practice alone.
- The window sends only what the child does (`practice:*` channels).
- `StartPractice`, `SubmitAnswer` and `NextTask` raise no event. Ibis hears about a practice alone when it ends (`PracticeFinished`).

Practising with Ibis:

- A practice with Ibis starts with `StartIbisPractice` or `StartPracticeFromTalk` (`application/ibis/startPractice.ts`). The start with Ibis is Ibis' own action.
- Both starts resolve the step, goal, topic and subject with one rule (`domain/practice/practiceStart.ts`) and finish an open practice of their kind first.
- The start with Ibis picks no tasks (Claude shows them) and refuses a scope with nothing to practise.
- A practice with Ibis is a `Practice` too (`Practice.withIbis`). The Ibis commands load it, apply the rules and show the result in the episode (`application/conversation/PracticeEpisode.ts`, which only carries messages to and from the agent).
- The rules: the subject is fixed after the first task and in a topic practice; `allows` lets through only items of the subject and scope, or ones it listed before.

Running practices and crashes:

- The running practices live in memory with a copy for a crash (`infrastructure/practice/FileRunningPractices.ts`: `tutor/alone.json`, `tutor/current.json`).
- After a crash the next start finishes it with `FinishPractice` (actor app, `recovered`).
- `FinishPractice` takes the content, plan and profile locks (`profileLock: true`): session, stars, learning states and the plan step are saved together.

Numbers:

| Rule | Value |
|---|---|
| Stars for right on the first try | 15 |
| Stars for right on the second try | 8 |
| Stars per session | 0 to 500 |
| Streak | stays on the same day, grows by one the next day, starts again at 1 after a gap |
| Badges | «7 Tage am Stück» (7 days in a row) and «Alles richtig» (all correct), once each |

The numbers of the Karteikasten are in [Learning methods](#learning-methods).

### Learning methods

What comes next, what an answer changes and what counts as progress is decided by the learning method of a topic (ADR-018). The learning state belongs to the child and the item, a word or a task (ADR-017).

| Part | Location |
|---|---|
| The interface: `next`, `afterAnswer`, `summary` | `domain/methods/LearningMethod.ts` |
| The methods there are; a topic without a method, or with an unknown one, uses the first | `domain/methods/MethodToolbox.ts`, filled in `compositionRoot.ts` |
| The Karteikasten | `domain/methods/FlashcardBox.ts`, `domain/methods/streakRule.ts` |
| The learning states of a child; raises `TopicSecured` | `domain/methods/LearningStates.ts` |
| The round of a scope, the only way to choose items | `application/methods/nextRound.ts` with `domain/methods/round.ts` |
| Answers into learning states, the only way to change them | `application/methods/recordAnswers.ts` |
| Counts (total, practised, due, secure) | `application/methods/learningSummary.ts` |
| The learning phase of a topic, computed and never stored (ADR-022) | `domain/methods/phase.ts`, applied in `domain/methods/round.ts` |
| Prior knowledge and self-ratings in a round | `application/methods/learnerFacts.ts` (`records.json`, `ratings.json`) |
| The area when the child chooses nothing | `domain/practice/practiceArea.ts`, `application/practice/defaultArea.ts` |
| The state of a topic for Ibis (`get_topic_state`) | `application/methods/topicState.ts` |

Who uses them:

- Practice alone (`StartPractice`), `next_round` (`GetNextRound` in a talk, `GetPracticeRound` in a practice) and worksheets (`makeWorksheet`) take their items from `nextRound`.
- In a running practice, `GetPracticeRound` counts the answers given so far, so a missed item comes back after a few others.
- The round takes the topics in turns. Each topic orders its items by its phase: Überblick brings never-practised items first and a missed one only after every third; Festigen keeps the method's order; Halten brings only due items.
- Only a topic the child chose alone is mixed with the other topics of its subject in Halten, never a step, a goal or a worksheet. The caller says so with `RoundRequest.topicAlone`. Why: a goal with one topic, a replaced step and a free sheet have the same scope as a topic chosen alone.
- Items in an active `priorKnowledge` record (`itemIds`) come after the others of the same reason. A topic rated «kann ich» without answers comes after the other topics' wanted items.
- Without a step, goal, topic or `wholeSubject`, the area rule chooses: a plan step of today whose kind fits, else the next exam with items never practised, else the current topic (`application/topics/currentTopics.ts`, shared with `GetTopicStats`), else a topic the mission's success lines name, else the whole subject.
- `next_round` in a talk takes `for` (`practice`, the default, or `sheet`). The area use (`ibis` or `sheet`) and the Halten mix follow from it. Why: the list must match the round that is really built, so a sheet's variants have a base from the sheet's round. A worksheet chooses its area once, before it derives title, focus, minutes and `test` from the chosen step (`application/worksheets/sheetArea.ts`).
- `FinishPractice`, `RecordWorksheetCheck` and `ClarifyWorksheetItem` pass their answers to `recordAnswers`. The answer to a variant counts for its base task.
- When every item of a topic is secure, `TopicSecured` tells Ibis, as evidence for a learning record.

The rules of the Karteikasten:

| Rule | Value |
|---|---|
| Compartments | 5; the last one is «sicher» (secure) |
| Rest per compartment | 0, 1, 3, 7 and 14 days |
| Moving on | 3 times in a row right at the first try |
| Right answers that count | in compartment 1 all of them, from compartment 2 on at most one per day |
| A form slip | counts as right |
| Wrong | back to compartment 1 |
| Order of a round | compartment 1 (missed, then never practised or longest ago, easy first), then what is due, then filled up from the lowest compartment |

The order of a round (`buildRound`). The scope decides what can be in it, the method what is wanted now, and the focus of a plan step only who goes first:

1. Items the method wants now, in the focus.
2. Other items the method wants now.
3. Items `'filled up'`, in the focus first.

- Within each part the order of the methods stays; with several methods in one scope they take turns.
- Items the child finds too hard or too easy (`RoundAsk.unfit`, [Sheet feedback](#sheet-feedback)) come after the others of the same reason, like prior knowledge. Nothing is dropped.
- An item that was just shown waits until three others were shown (`REPEAT_GAP`).
- A round is full as long as its scope holds enough items. The focus never shortens it.

The scope of a step, a goal and a topic comes from one function, `askedScope` in `application/topics/scopeFor.ts`, for `next_round`, `list_tasks` and worksheets. A topic narrows the scope of a goal and never lifts its limit.

Which method a topic has (`Topic.method`, `Topic.methodBy`):

- Ibis sets it with `propose_method` (`ProposeMethod`). It takes effect at once.
- The parents set it with `SetTopicMethod` (Eltern → Fächer). From then on Ibis' proposals are refused.
- Changing it keeps the learning states, because all methods share their shape.

To add a method:

1. Write a class that implements `LearningMethod`, with its test.
2. Add it to the `MethodToolbox` in `compositionRoot.ts`.

### Listening and languages

A subject keeps its languages as data (ADR-038), and each way to hear a word is a learning item of its own (ADR-039).

| Part | Location |
|---|---|
| Tags, profiles, the spoken side of a word | `domain/languages/` |
| The key of an item per direction (`<wordId>~hear-write`, `<wordId>~hear-meaning`) | `domain/methods/direction.ts` |
| Tasks for a direction | `domain/content/pick.ts` |
| Which items count now | `application/methods/learningItems.ts` |
| The text of the shown task, only to play it | `application/practice/commands/Listen.ts` |
| Reading aloud for Ibis (`speak`) | `application/ibis/commands/Speak.ts` |
| Languages, voice and the switch at the subject | `application/subjects/commands/` (`SetSubjectLanguages`, `ChooseVoice`, `SetListening`) |
| Choice of the voice, reading aloud | `renderer/src/lib/voices.ts`, `renderer/src/lib/speech.ts` |
| Letter keys and keyboard | `renderer/src/lib/letters.ts` |

- A direction enters a round only after its word was practised in writing. Why: no child gets a dictation of an unknown word.
- The questions of one listening text stay together in a round.
- A practice test allows three plays per task. The count is in the running practice, so a restart does not reset it.
- Every new caller of the learning items passes the subjects (`LearningContent.subjects`), so the type check finds a caller that forgets listening.
- `Listen` raises no event (ADR-005, ADR-010).
- `speak` refuses in a practice test and refuses a text with the solution of the open task.

### Jobs

Approval:

- `DecideJob` (the parents, `inbox:decide`) and `ApproveJob` (adults approve their own material, actor app) share `application/jobs/decide.ts`.
- It handles the subject, the topic through the `TopicBook`, the words and tasks into practising (`ContentBook.addFromJob`, only what is missing after a half saved approval) and the events `MaterialApproved` and `MaterialNotForGoal`.
- For a web find (kind `source`, ADR-021) a yes writes its «use for» line as the source's purpose, stores whether the child may open the page and raises `SourceApproved`; a no puts the address on the rejected list in `sources.json` and raises `SourceRejected`.

Queueing:

- A command that gives Claude work (`UploadMaterial`, `AddMaterialText`, `MakeExercises`, `RetryJob`, `ReturnWorksheet`) only saves a job with status «running» (`MaterialJob.queue` or `retry`).
- The job raises `JobQueued`; the after-commit handler `StartQueuedJob` starts it once the job is on disk.
- `JobQueued` is for the app only: it has no sentence for Ibis and `JsonlEventLog` skips it (`APP_ONLY_EVENTS`).

The job worker and the Claude work (ADR-016):

- A job has three parts: the use cases decide what happens, the driver `presentation/jobs/JobWorker.ts` decides when, and the adapter `infrastructure/jobs/AgentWork.ts` behind `IAgentWork` does the work with Claude.
- Running Claude stays outside the mediator. The worker starts, cancels and resumes jobs after a crash and implements `IJobs`. It asks `IAgentWork` to read material, make exercises, read a returned sheet or diagnose its wrong maths tasks.
- `AgentWork` checks that the files are there, counts PDF pages, builds the prompt, sets the time limit, calls `IAgent` (`infrastructure/agents/claude/ClaudeAgent.ts`) and parses the JSON. A failure the kid may read comes back as a `KidError`.
- The worker reads no kid files and decides nothing. Which jobs to resume and which waiting jobs the adults mode approves comes from the query `ListOpenJobs`; the sheet to check comes from `GetWorksheetCheckPrompt`, the tasks to diagnose from `GetSheetDiagnosisPrompt`.
- It sends Claude's answers raw. Cleaning and judging happen in `RecordJobResult`, `RecordWorksheetCheck` and `RecordSheetDiagnosis`.
- What Claude's prompt needs comes from the queries in `application/jobs/queries`: `GetMaterialPrompt` (subjects, live topics, active goals, the files of the material) and `GetExercisesPrompt` (age, subject, topic, words, earlier tasks, and the stumbling blocks of the topics in the phase consolidate).
- The worker hands these prompts to `IAgentWork`; only the adapter turns them into text.
- The worker writes no files and no events: every step of a job is a command it sends as the app (ADR-009).

A homework photo (`photo-reading`, [ADR-036](adr/036-homework-photos-hold-no-solutions.md)):

1. `UploadHomework` makes a material entry and a job of kind `photo-reading` with the child's words (`homework.ask`).
2. The job reads the photo with the skill `material`, section «Homework photo»; `RecordHomeworkReading` stores the transcription in `homework.reading`.
3. `HomeworkRead` tells Ibis. The tool `get_photo_reading` gives the transcription; `get_overview` lists the open photos in `homeworkPhotos`.
4. Approval means «make similar exercises»: `HomeworkApproved` makes `MakeExercisesFromHomework` queue an `exercises` job, which waits for its own approval. A rejection takes the transcription from Ibis.

- A homework is open for 14 days from its upload (`HOMEWORK_OPEN_DAYS`). While it is open, `repeatsHomework` compares every task, variant, lesson block and new exercise with it, by numbers or, with fewer than two numbers, by words (`application/methods/homeworkNow.ts`).
- A homework is never a source (`approvedSources`).

The steps of a job:

| Command | What it does |
|---|---|
| `StartJobRun` | Counts the attempt and saves the job before Claude starts (`MaterialJob.startRun`, which fails the job after three attempts). |
| `RecordJobResult` | Stores Claude's answer without the maths tasks that lack a valid `check` (ADR-019; their number stays in `refused`), recognises subject, topic and goal (`application/jobs/recognise.ts`) and raises `MaterialRead`. Not for the adults' own profile: the job worker (`JobWorker`) then approves that job with `ApproveJob`. The rule is `application/jobs/autoApproval.ts`; it also covers the waiting jobs `approveWaiting` approves when the adults mode is turned on. |
| `FailJob` | Ends a failed run. |
| `FinishCheckJob` | Ends a checked sheet. |
| `RecordWorksheetCheck` | Judges a returned sheet. When Claude's reading cannot be used (another sheet, nothing readable) it throws and saves nothing. |
| `RecordSheetDiagnosis` | Stores the first wrong step of each wrong maths task in the sheet and its session and raises `WorksheetDiagnosed`. Once per sheet. |
| `FailWorksheetCheck` | Sent by the job worker (`JobWorker`) when `RecordWorksheetCheck` threw. |
| `RecordHomeworkReading` | Stores the transcription of a homework photo (`cleanHomework`: a whitelist of fields, no solution, no private line), leaves `result` empty and raises `HomeworkRead`, so Ibis can help before the approval ([ADR-036](adr/036-homework-photos-hold-no-solutions.md)). |
| `RecordSourceFinds` | Cleans the answer of a source search (`cleanFinds`), turns each find into a waiting `source` job with a `web` material entry in the search's place, and ends the search with `SourcesFound`. The worker then offers each find to `ApproveJob` (adults mode only). |
| `RecordJobProgress` | Stores a progress change of the running run. Quiet: no event for Ibis. |
| `CancelJob` | Sent by the kid or the parents for a running material or exercises job. Aborts Claude, then fails the job with «Abgebrochen.». A sheet check cannot be cancelled: the returned sheet has no way back from it (`jobActions`). |

Progress, end notice and timings (all job kinds share one mechanism):

| Part | Rule | Where |
|---|---|---|
| Stream | Every job call to Claude runs with `--output-format stream-json`. Unknown events are ignored, so a format change only loses progress, never the answer. | `askClaude` in `infrastructure/agents/claude/claudeAsk.ts` |
| Activities | Stream events become a few activities: a file is read (`Read` tool use and its result), a skill is loaded, the answer text starts (`--include-partial-messages`). | `infrastructure/agents/claude/claudeActivity.ts` |
| Steps | Activities fold into the job's `run`: fixed steps per kind and a state per file (waiting, reading, read, problem). Steps only move forward; a later successful read of a file clears its problem. | `domain/material/jobProgress.ts` |
| Saving progress | The worker sends each change as `RecordJobProgress`, one write at a time. A failed write only logs; the job goes on. | `presentation/jobs/JobWorker.ts` |
| Expectation | `ListInbox` adds a `progress` view with the steps, the start time and an expected range from the last finished jobs of the same kind (per page for material; fixed defaults until three jobs are measured). Past 1.5 × the upper end the row says it takes longer than usual. | `domain/material/jobTimings.ts`, `domain/material/jobView.ts` |
| End notice | A done or failed job (not a cancelled one) raises `jobEnded`: a notice with «Ansehen» in the window, and, when the window is not focused, a macOS notification with a fixed text per kind (no job title, no kid name, no content). A job that the start fails after `MAX_JOB_ATTEMPTS` crashes raises it too. | `StartQueuedJob`, `presentation/jobs/JobWorker.ts`, `IJobNotices`, `infrastructure/electron/ElectronShell.ts` |
| End notice per view | The view decides which notices it shows and where «Ansehen» and a click on the macOS notification lead: the learner view shows only the learner's own jobs and opens Practice or Material; the parents' area shows every kid's jobs except sheet checks (the kid's own result, not listed in «Freigaben») and opens «Freigaben»; the Welcome screen shows none. «Ansehen» never switches the kid. | `renderer/src/lib/jobEndNotice.ts`, `renderer/src/components/JobEndNotice.tsx` |
| Timings | Closing a run writes `timing` on the job (kind, pages, files, total and per step, outcome, attempts) and logs `job.finished` with one `<step>Ms` field per step. `call.finished` has `firstEventMs`. The parents see the evaluation with up to three suggestions. | `GetJobTimings`, `pages/parents/JobTimings.tsx` |
| Files of a batch | Claude names the file of every word and task (`file`) and a `problem` per file. `cleanResult` keeps only names of the job's own files. Approved words and tasks keep `file` for source notes. | `domain/material/cleanResult.ts`, `ContentBook.addFromJob` |
| Fixing a file | Before approval the parents upload a file again (the whole batch is read again as one job) or take it out with its words and tasks (the last file withdraws the material). | `ReplaceMaterialFile`, `RemoveMaterialFile` |

- The window only ticks the clock; the main process computes steps, expectation and states.
- Why the resumed run starts fresh: the shown progress stays honest, Claude reads the files again anyway.

### Representation library

Templates of figures live in one library for all children (ADR-023, ADR-015).

```mermaid
flowchart LR
  M[Material job] -->|find_representations| L[(representations/library.json)]
  M -->|draw_representation| F[FigureImages]
  M --> R[RecordJobResult]
  R -->|propose, crops| L
  D[DecideJob / ApproveJob] -->|decide| L
  K[Kid or parents: looks different] --> C[ReportRepresentationMismatch]
  C --> J[Revision job, kind representation]
  J --> R
```

| Part | Rule | Where |
|---|---|---|
| Library | `RepresentationLibrary` holds entries with numbered versions (`pending`, `approved`, `rejected`). One pending version per template at a time; a rejected job drops its versions. | `domain/representations/RepresentationLibrary.ts` |
| Storage | `representations/library.json` and `representations/<id>/v<n>-original.png`. Shared by all kids: the repository re-reads the file on commit and replays only its own changes under the lock `representations`. It is the first unit of work participant, so a replay it refuses leaves no other file written. A broken file reads as an empty library. | `infrastructure/representations/JsonRepresentationLibrary.ts` |
| Unit of work | The library is a participant after the material files, so its crops are on disk before a task refers to them. | `presentation/compositionRoot.ts` |
| Linking | `RecordJobResult` cuts the crops (`IFigureImages.crop`), resolves `use: { id, version }` to the approved snapshot and proposes `new` templates once per name; a task keeps `representation.source` and `original`. | `domain/representations/linkTemplates.ts` |
| Job tools | A material job's Claude call gets an MCP token (`IbisSessions.openJob`) that sees only `find_representations` and `draw_representation`; the token ends with the call. Drawing is limited to three rounds per template (`MAX_DRAW_ROUNDS`). | `presentation/mcp/jobTools.ts`, `infrastructure/ibis/JobEpisode.ts` |
| Drawing | An offscreen sandboxed window without scripts renders the resolved scene; its next `paint` is the PNG. A hidden window paints nothing, so `capturePage` on it fails. Without the window the tool refuses. | `infrastructure/electron/FigureImages.ts` |
| Approval | Approving a job approves its pending versions; a revision job raises `RepresentationApproved` and replaces the snapshot of the kid's tasks whose values still fit (`ContentBook.upgradeTemplate`). | `application/jobs/decide.ts` |
| Feedback | `ReportRepresentationMismatch` queues a job of kind `representation` with the task, the template version and an optional photo; `GetRevisionPrompt` feeds it to `IAgentWork.reviseRepresentation`. | `application/material/commands/ReportRepresentationMismatch.ts`, `application/jobs/revision.ts` |
| Evaluation | `GetRepresentationStats` counts per template tasks, versions and reports, plus fallbacks to the crop and traced SVG. | `pages/parents/RepresentationStats.tsx` |

### Tests

| What | Where |
|---|---|
| Each use case | Next to its handler (`application/goals/commands/AddGoal.test.ts` …), through the mediator with the real behaviors, against the in-memory fakes and the mediators in `test/fakes/`: `goalMediator`, `topicMediator`, `practiceWithPlan`, `jobMediator`, `materialMediator`, `worksheetMediator`, `appMediator`, and `ibisWorld` with a fake host and fake episodes for the Ibis use cases. |
| Each behavior | Next to it (`application/behaviors/UnitOfWorkBehavior.test.ts` …). |
| Aggregates without files | Next to them (`domain/goals/GoalBook.test.ts`, `domain/topics/TopicBook.test.ts`, `domain/practice/Practice.test.ts`, `domain/progress/Progress.test.ts` …). |
| The event sentences | `application/conversation/eventText.test.ts` |
| The conversation rules (turn limit, note, transcript) | `application/conversation/*.test.ts` with fake ports; with files in `test/host.test.ts`, `test/talk.test.ts` |
| The agent orders, byte for byte | `test/agentOrders.test.ts` with `test/fixtures/agentOrders.json` |
| Files of the infrastructure | Next to them (`infrastructure/events/eventFile.test.ts`, `JsonlEventLog.test.ts`, `infrastructure/ibis/FileTranscript.test.ts`, `infrastructure/jobs/AgentWork.test.ts` …). |

- The architecture rule `use-case-has-test` fails when a command, query or event handler has no test next to it.
- `test/writingHandlersRaiseEvents.test.ts` runs every command once and fails when one raises no event. Exceptions: the steps inside a running practice (`PRACTICE_STEPS`, ADR-005; `IBIS_STEPS`, ADR-010), which it runs and checks for no event, and the commands in its `QUIET` list, each with a reason that `QUIET_BECAUSE` maps to an accepted ADR (ADR-006, ADR-009, ADR-011, ADR-013, ADR-014).
- Only the unit of work writes events. The one exception is the Ibis conversation (`IbisHost`: a message while Claude is missing; `transcriptRules.ts`: talk lines Ibis has not heard) (ADR-009).
- `test/architecture.test.ts` checks both this and that only `JsonJobRepository` writes job files.

## Architecture rules

`src/main` is split into four layers, one folder each (ADR-001): `domain`, `application`, `infrastructure` and `presentation`. `test/architecture.test.ts` reads the imports of every file in `src/` and checks the rules below.

Why a test: a rule that is only written down is forgotten; a rule in a test fails the moment someone breaks it, person or agent.

| Rule | Test (rule id) | Why |
|---|---|---|
| Every file of the main process lives in a layer. Only the entry point `src/main/index.ts` stays outside. | `main-in-layer` | Its folder says what a file may know. |
| `src/shared` holds only `contracts/` (what window and main process agree on: inputs, settings values, dates) and `views/` (what the window shows). | `shared-in-folder` | Its folder says whether a type is an agreement or a view; the domain keeps its own types. |
| The domain imports no `node:*` module (with or without the prefix) and no `electron`. | `domain-no-io` | The domain holds the rules only. Without files and Electron it runs and is tested anywhere. |
| The domain imports nothing from another layer, from old `src/main` code or from `src/shared`. | `domain-no-layers` | The domain is the centre. A change outside can never break a rule. |
| The application imports only the domain, itself and `src/shared`: no `node:*` module and not `electron`. | `application-inward` | Use cases name what they need as interfaces in `application/abstractions/`. Files, Claude and IPC are plugged in from outside, so handlers can be tested with fakes. |
| Infrastructure imports nothing from presentation, the entry point, the preload or the renderer. | `infrastructure-no-presentation` | Infrastructure does what the application asks for. It never calls the entry points. |
| Infrastructure imports neither the mediator (`application/abstractions/Mediator.ts`) nor a command or query module (`application/<aggregate>/commands\|queries/…`), and calls no `mediator.send` or `.send(…Command\|Query`. No exception list. | `infrastructure-no-mediator` | Infrastructure is driven; only presentation drives the application with requests (ADR-016). |
| A port in `application/abstractions/` imports no command or query module (`application/<aggregate>/commands\|queries/…`). The types a port names are defined in the port or the domain; queries import them from the port. | `ports-no-requests` | Ports are the contract adapters see. A port that imports a use case leaks request modules into infrastructure (ADR-016). |
| Presentation imports only the mediator (`application/abstractions/Mediator.ts`), command and query types (`application/<aggregate>/commands\|queries/…`), `src/shared/contracts`, `src/shared/views` and itself.<br>From a use case file it names only the request type: never a `…Handler`, never the default export (`import H from`, `{ default as H }`), never the whole module (`import * as`, `import()`).<br>Exception: `presentation/compositionRoot.ts` and its registration lists in `presentation/handlers/` (`ibisHandlers.ts`, `workspaceHandlers.ts`) wire all layers together and are the only place that names a handler.<br>Drivers in `presentation/jobs/` and `presentation/startup/` may also import ports (`application/abstractions/…`) and the domain (ADR-016). | `presentation-mediator-only` | IPC channels and MCP tools only send requests to the mediator. So nobody can skip the checks, the parents' password, the lock or the event (ADR-002). |
| Only `presentation/` and `application/behaviors/` import `register` or `createMediator` from `application/behaviors/createMediator.ts` (tests aside). | `register-only-in-presentation` | The composition root decides which handler answers which request; a use case never wires the mediator itself. |
| The renderer imports from outside `src/renderer` only `src/shared/contracts` and `src/shared/views`. | `renderer-contracts-only` | The window only displays. It sees data as contracts and view models, never the code behind them. |
| `src/shared` imports nothing from `src/main`, `src/preload` or `src/renderer`. | `shared-standalone` | Shared code is used by the window and the main process alike, so it may not pull either side in. |
| The window never reads `plan.json`, `goals.json`, `appointments.json`, `days.json` or `learning.json` raw (`ibis.read(…, '<file>')`). It takes the plan view (`GetPlanView`) and the topic stats (`GetTopicStats`). | "the window reads the plan and the flashcards only through views" (`renderer-reads-views`, `VIEW_ONLY_FILES`) | Late steps, progress, the minutes of a day and secure items are rules; computed in the window they drift from the domain. |
| A module in `src/shared/views` exports no function, only types and constant data (checked by importing it). | `views-no-logic` | A view is only a shape the window shows. Rules live in the domain and reach the window as query results, so they exist once. |
| Tests (`*.test.ts`) keep no layer rule: they may use Node and the fakes in `test/`. But no file the app runs imports a test or anything in `test/` (`test/fakes`, `test/helpers`). | `no-test-code` | Tests and their fakes are not part of the app, so the build never needs them and a fake can never end up in the app. |
| Every use case in `application/<aggregate>/commands/<X>` exports `XCommand` and `XCommandHandler`; in `queries/<X>` it exports `XQuery` and `XQueryHandler`. `XCommand.schema` is a zod schema, and `XCommand.name` is `X`. | "use cases follow the naming conventions" | One name leads to the request, its handler and its check. The Validation behavior needs the schema (ADR-002). |
| Commands save and raise their events through the unit of work:<br>• No file in `application/` outside `behaviors/` uses `IEventLog`.<br>• `unitOfWork: false` only in `application/ibis/commands/`, with a `// Why no UnitOfWork: …` comment above.<br>• Every kid file (`KidFiles`) has exactly one writer, its repository (`KID_FILE_OWNERS` in `test/architecture/conventions.ts`, migrations aside). Any other `writeKidFile(` call fails, with a literal or a computed file name.<br>• The other kid data has one writer each too (`KID_PATH_OWNERS`): `sessions/` `JsonSessionRepository`; `inbox/` `JsonJobRepository`; `worksheets/ws-*.json` `JsonWorksheetRepository`; `worksheets/*.pdf` and `worksheets/*-scan.*` `FileWorksheets`; `material/` `FileMaterialStore`; `tutor/current.json` and `tutor/alone.json` `FileRunningPractices`. A write through their helpers (`sessionPath`, `saveJob`, `jobFile`, `writeWorksheet`, `worksheetFile`, `practiceFile`) or with their literal name fails elsewhere.<br>• `tutor/talk.jsonl`, `journal.jsonl` and `events.jsonl` are no aggregate data (ADR-003, ADR-009); they have one owner each in `KID_LOG_OWNERS` and are appended at once. | "commands save and raise their events through the unit of work; each aggregate file has one writer", "every kid file has an owner that exists and writes it" | A command that saves or tells Ibis on its own can save half and tell Ibis about what was not saved (ADR-002, ADR-003). |
| Every owner in `KID_FILE_OWNERS` and `KID_PATH_OWNERS` is built in `compositionRoot.ts` (or built once in its own module and imported there, like `runningPractices`) and is in its `participants` list. | "every owner of kid data takes part in the unit of work" | An owner outside the unit of work writes at once, so a command that fails later leaves half its change on disk. |
| Only repositories (`infrastructure/<area>/Json…Repository.ts` and the owners), `persistence/storage.ts`, `persistence/normalize.ts` and the migrations read raw kid data. They alone import a kid data helper (`readKidFile`, `recentSessions`, `listKids`, `readJob`, `inbox`, `saveJob`, `readWorksheet`, `writeWorksheet`, `listWorksheets`, `worksheetFile`, `practiceFile`, `sessionPath`) from `storage.ts` or an owner, or call `readJson` on a path under `kidFolder(`.<br>One named reader gives its reason in `RAW_KID_READERS`: `FileKidStore` (the window's read-only `data:read`, and `IKidStore.list` for everyone else). | `kid-files-through-repositories` | Every rule about a file sits next to its one reader; a query, the job worker or another store does not decide from raw files. |
| Every name joined to the kid folder (`path.join(kidFolder(…), '<name>' …)`, or `path.join(folder, '<name>' …)` after `const folder = kidFolder(…)`) has an owner in `KID_FILE_OWNERS`, `KID_PATH_OWNERS` or `KID_LOG_OWNERS`, binary files (`material/`, `worksheets/*-scan.*`, `worksheets/*.pdf`) included, and only that owner joins it, to read or to write. `persistence/storage.ts` and the migrations are left out; Claude's working folder is the bare `kidFolder(…)`. | "every name joined to the kid folder has an owner, and only the owner uses it" (`checkKidPathsOwned`) | Every read and write of a kid file sits next to its one owner, so its rules (where, which name, what may be missing) exist once. |
| Only the owners of kid data (`KID_FILE_OWNERS`, `KID_PATH_OWNERS`, `KID_LOG_OWNERS`), `persistence/storage.ts`, the migrations and the places that hand an agent the bare kid folder as its working folder (`AGENT_WORKING_FOLDERS`: `ClaudeAgent`, `AntigravityAgent`, `CodexAgent`, `AgentWork`, `worksheetCheck`, `SandboxSkillScripts`) reference `kidFolder` at all: a call, an import under another name and a value reference such as `ids.map(kidFolder)` count alike. | "only the owners of kid data, storage, migrations and the Claude working folders reference kidFolder" (`checkKidFolderCallers`) | A file that never reaches the kid folder cannot join a name to it, however it builds the path, so the join check above has no blind spot outside these files. |
| No file in `presentation/mcp/` imports zod as a value or builds a zod shape (`import type` is fine). A tool takes the `*Args` shape its command or query exports. | "the MCP tools build no zod shapes of their own" | A limit exists once: the window and Claude are checked by the same shape. |
| A file with a class holds one class and is named like it (`IbisHost.ts` holds `IbisHost`). A use case file is named after the use case and holds its handler (`AddGoal.ts` holds `AddGoalCommandHandler`). Tests and `test/` are left out. | "a file with a class is named like the class" (ESLint `max-classes-per-file` counts the classes) | Whoever looks for a class finds its file by its name, and no second class hides in a file named after another one (ADR-007). |
| No comments in `src/`, `test/` (fixtures aside) and `scripts/`, apart from comments that start with `Why` and tool directives (`eslint-disable…`, `@ts-…`, `prettier-ignore`, `/// <reference …>`). Up to two whole-line `//` comments directly below a `Why` line belong to it; a longer why belongs in `docs/`. | "the code has no comments apart from why comments and tool directives" | Comments drift from the code and mislead people and agents; the code says what and how, a comment only says why (ADR-008). |
| Every class that implements `IDomainEventHandler` lives in `application/<aggregate>/eventHandlers/`, and every file there implements it. | "domain event handlers live in application/<aggregate>/eventHandlers/" | What follows an event is found in one place per aggregate, next to its commands and queries (ADR-003). |
| Every file in `application/<aggregate>/commands/`, `queries/` and `eventHandlers/` has its `<Name>.test.ts` next to it (a use case folder holds at least one test). | `use-case-has-test`: "every command, query and domain event handler has its test next to it" | A use case without a test is seen at once, and a test never hides in a file named after another use case. |

### Where new code goes

| New code | Location |
|---|---|
| Use case | A file `application/<aggregate>/commands/<UseCase>.ts` (or `queries/`), or a folder `<UseCase>/` with `<UseCase>.ts`. Build the request type with `defineCommand` or `defineQuery` from `application/abstractions/Mediator.ts`, so it carries its name, kind and zod schema. |
| Rules and domain events | The aggregate in `domain/` (base class `Entity`, `raise`, `takeEvents`, ADR-003). |
| What another aggregate does when an event happens | A domain event handler in `application/<aggregate>/eventHandlers/`, registered in the composition root. |
| Reading and writing files, calling Claude and so on | `infrastructure/`, behind an interface in `application/abstractions/`. |
| IPC channels and MCP tools | `presentation/`. |

### Where tests go

- A test sits next to the file it tests, named after it: `domain/topics/TopicBook.test.ts` beside `TopicBook.ts`, `application/goals/commands/AddGoal.test.ts` beside `AddGoal.ts`.
  Why: whoever opens a folder sees at once whether a file has a test, and a test moves along when its file moves.
- A use case gets its own test file, also when one handler file used to share a test file with others.
- A test that drives several commands goes next to the one it is about.
- Only tests that belong to no single file stay in `test/`:
  - the architecture tests and their fixtures (`test/architecture/`, `test/fixtures/`);
  - the consistency, migration and integration tests that drive the app through its files and the composition root: `consistency`, `migrations`, `issueTemplates` (the issue forms match the fields the app fills in), and the integration tests `adults`, `feedback`, `goals`, `host`, `material`, `practice`, `review`, `settings`, `talk`, `topics`, `worksheets`;
  - `reviewInstructions.test.ts` (keeps `REVIEW.md` pointing to files that exist);
  - `writingHandlersRaiseEvents.test.ts`.
- What tests share lives in `test/fakes/` (in-memory stand-ins and the mediators wired with them, for example `goalMediator` in `test/fakes/goals.ts`) and `test/helpers/`.
- The build bundles from `src/main/index.ts`, so a test is never in the app.
- `tsconfig.node.json` type-checks every test; `tsconfig.web.json` leaves them out.
- `npm test` runs `src/**/*.test.ts` and `test/*.test.ts`, not `test/**`. Why: the fixtures hold test files that must not run.
- The convention checks skip test files: `AddGoal.test.ts` is no use case and a test in `eventHandlers/` no handler.

### The exception list

`test/architecture/exceptions.ts` is empty: every file keeps every rule.

- Should old code ever have to break a rule for a while, it is listed there, per rule, one line per file that still breaks it.
- An entry is always the file, never the import target, so it cannot excuse another file.

The list may only shrink:

- When code moves into a layer, remove its entry. The test fails on an entry that no longer breaks its rule ("remove it from the exception list"), so the list cannot hold dead entries.
- New code never gets an entry. A new file that breaks a rule fails the test with the file, the import, the rule and why, even when an old file imports the same target.
- The test does not compare the list against `main`, because git in tests is fragile. A growing list shows up in the diff of the pull request; the review rejects it.

### How the test works

- `test/architecture/imports.ts` is a small text scanner, not the TypeScript compiler. Why: TypeScript 7 has no stable JS API.
- It masks comments, strings and regular expressions first, then finds `import … from`, `import type`, `export … from`, `import "x"` and `import("x")`, multi-line too.
- `import type` counts: a type is a dependency as well.
- Fixtures in `test/fixtures/architecture/` prove that every rule catches its violation and that the convention check fails a broken use case, so no rule can pass by accident.
- Run it alone with `node --test --env-file=test/test.env test/architecture.test.ts`.
- Two lock files hold checksums that only a deliberate edit changes: `test/architecture/migrations.lock.json` (shipped migrations) and `test/architecture/formats.lock.json` (stored shapes in `src/main/domain/<area>/types.ts`, and the number of migrations). A failing check prints the new checksum and what to do first.
  Why no script updates them: the update is the moment to decide whether a migration is needed.
- Rules inside one file are ESLint rules, not scanner rules ([Rule → check](#rule--check)).

## Rule → check

Every rule of the ADRs, of this document and of `AGENTS.md` has one kind of check. A rule that a tool can check fails while the code is written or at the latest in `npm test`; only the rest is left to the review.

| Kind | When | Where it fails |
|---|---|---|
| **ESLint** | The rule reads one file: a call, an import, a property. | In the editor and in `npm run lint`. Rules in `eslint.config.js`, one block per folder (`files`); tests in `test/eslintRules.test.ts`. |
| **Architecture test** | The rule spans several files, lists or wiring. | In `npm test`: `test/architecture.test.ts` with the checks in `test/architecture/conventions.ts` and `test/architecture/locks.ts`. |
| **Other test** | A named test file checks the behaviour itself. | In `npm test`. |
| **Review** | No tool can decide it: meaning, language, taste, evals. | In the code review; the rule is listed in `REVIEW.md` and only there. |

- Every new check's message says the rule, why (ADR or section) and what to do instead, so an agent can correct itself.
- Every check has a test with one case it must catch and one it must let pass.
- Choose ESLint before a text scanner. Why: ESLint reads the syntax tree and shows the error in the editor; the scanner in `test/architecture/imports.ts` is only for rules across files.
- Two ESLint blocks that both set `no-restricted-syntax` or `no-restricted-properties` on the same file replace each other. Keep the `files` of such blocks apart; `test/eslintRules.test.ts` proves each selector still fires.

### Architecture

| Rule | Source | Check | Where |
|---|---|---|---|
| Layers, imports, use case names, unit of work, kid file owners, raw reads, MCP shapes, event handler place, one class per file, no comments, no mediator in infrastructure, ports without requests | ADR-001, ADR-002, ADR-003, ADR-007, ADR-008, ADR-009, ADR-016 | Architecture test | The rows of [Architecture rules](#architecture-rules) |
| Domain and application read no clock (`Date.now`, `performance.now`, `new Date()` without a value) | ADR-001 | ESLint `no-restricted-properties`, `no-restricted-syntax` | `eslint.config.js`, block `src/main/domain`, `src/main/application` |
| Domain and application use no hidden randomness (`Math.random()`, `crypto.randomUUID`); a `random` parameter with `Math.random` as default is allowed | ADR-001 | ESLint `no-restricted-syntax`, `no-restricted-properties` | same block |
| Domain and application read no `process.env` | ADR-001 | ESLint `no-restricted-properties` | same block |
| A handler checks no input (`clip(`, `.trim()`, a regex `.test(`, `Math.min`/`Math.max` on `input.…`/`args.…`, `input.x || <literal>`); the schema does | ADR-002, [Input validation](#input-validation) | ESLint `no-restricted-syntax` inside `ClassDeclaration[id.name=/Handler$/]`, Review (helper modules, destructured inputs) | same block; `REVIEW.md` |
| An IPC channel or MCP tool sends exactly one request | ADR-002 | Architecture test "every IPC channel and MCP tool sends exactly one request" | `checkOneRequestPerEntry` |
| A query only reads: no command import, no `IEventLog`, no write call, no `load` or `mark…` call, no `runningPractice`/`ownPractice` (they load for a change; a query uses `peek`) | ADR-002 (CQRS) | Architecture test "queries only read" | `checkQueriesRead` |
| A query starts no process (a Claude call, a tool check); that is a command | ADR-002 (CQRS) | Review | `REVIEW.md` |
| Infrastructure holds no agent order, no text for the kid and no copy of a domain list; exceptions are named with a reason and may only shrink | ADR-026 | Architecture test "infrastructure holds no agent orders"; German text is found by umlauts and a short word list (`GERMAN_TEXT`), so a German text without either slips through and is left to review | `checkInfrastructureHoldsNoOrders`, `INFRASTRUCTURE_TEXTS` |
| Only an agent adapter in `infrastructure/agents/` imports `node:child_process`; exceptions are named with a reason and may only shrink (the jobs of the setup, the login shell, the skill scripts) | ADR-027 | Architecture test "only an agent adapter starts processes and knows Claude tool names and arguments" | `checkAgentProcesses`, `AGENT_PROCESS_EXCEPTIONS` |
| No file outside `infrastructure/agents/` holds a Claude tool name (`'Read'`, `'Skill'`, `'WebSearch'` …), a Claude argument (`--tools`, `--allowedTools`, `--mcp-config` …), an `mcp__` name or starts `claude`; a call names capabilities (`AgentAccess`) | ADR-027 | same test (`checkAgentTerms`); it reads string literals, so a tool name built from parts slips through and is left to review | `checkAgentTerms`, `AGENT_TERM_EXCEPTIONS` |
| A default (`DEFAULT_…`) lives in domain or application, never in infrastructure or presentation | ADR-001 | Architecture test "defaults live only in domain and application" (named `DEFAULT_…` constants in infrastructure and presentation), Review (inline fallbacks such as `?? 30`, the renderer) | `checkDefaultsInCore`, `OUTER_DEFAULTS`; `REVIEW.md` |
| A unit-of-work participant's `commit` lets every write error through | ADR-003 | Review | `REVIEW.md` |
| Every writing command raises an event; the silent and quiet ones name the ADR that allows it | ADR-003, ADR-005, ADR-006, ADR-009, ADR-010, ADR-011, ADR-013, ADR-014 | Other test | `test/writingHandlersRaiseEvents.test.ts` (`CASES`, `QUIET_BECAUSE`, `PRACTICE_STEPS`, `IBIS_STEPS`) |
| The steps of a practice, alone and with Ibis, raise no event | ADR-005, ADR-010 | Other test | same file, every step is run |
| A before-save event handler uses only repositories; an after-commit handler uses none | ADR-003, [Domain event handlers](#domain-event-handlers) | Architecture test "domain event handlers use only repositories before the save and none after it" | `checkEventHandlerDeps` |
| An after-commit handler raises no event at run time | ADR-003 | Other test | `application/behaviors/UnitOfWorkBehavior.test.ts` |
| No Rust and no native module without a new ADR | ADR-004 | Review | `REVIEW.md` |
| Prettier formats, ESLint checks, typed rules, sorted imports | ADR-007 | ESLint, `npm run format:check` | `eslint.config.js`, `.prettierrc.json` |
| An accepted ADR follows the template and is not changed in substance | ADR template | Other test (format), Review (substance) | `test/adr.test.ts`, `REVIEW.md` |
| Every MCP tool is called in its integration test | `AGENTS.md` "Claude integration" | Architecture test "every MCP tool is called in its integration test" | `checkMcpToolsTested` |
| A command, query and event handler has its test next to it; app code imports no test | `AGENTS.md` "Tests" | Architecture test | `use-case-has-test`, `no-test-code` |
| One learning state per child and item; a second finish or check counts nothing twice | ADR-017 | Other test | `domain/methods/LearningStates.test.ts`, `application/practice/commands/FinishPractice.test.ts` |
| A new learning method passes through practice, `next_round` and worksheets without changing them | ADR-018 | Other test | `test/methods.test.ts` |
| Items are chosen only by `nextRound`, states changed only by `recordAnswers` | ADR-017, ADR-018 | Review | `REVIEW.md` |
| Star, level and badge rules live only in `domain/progress` and meet the simulated targets | [Rewards](rewards.md) | Other test (simulation), Review (rules elsewhere) | `domain/progress/rewardSimulation.test.ts`, `REVIEW.md` |
| One mission per subject; the frame is not stored twice | ADR-012 | Other test | `application/workspace/commands/SetMission.test.ts` and its neighbours |
| Figures are templates of safe blocks; no free SVG from Claude | ADR-015 | Other test | `domain/representations/*.test.ts`, `test/representationExamples.test.ts` |
| A maths task or variant from Claude without a valid `check` is refused | ADR-019 | Other test | `domain/content/mathContent.test.ts`, `domain/content/variant.test.ts`, `domain/material/cleanResult.test.ts` |
| Maths follows `solve-math-rigorously`; the source gives the method | ADR-019 | Review, skill evals | `skills/*/evals/evals.json` |
| A model only shows something: no answer fields | ADR-015, ADR-019 | Other test | `domain/representations/modelScene.test.ts`, `test/representationExamples.test.ts` |
| Recording a diagnosis in a practice raises no event | ADR-020 | Other test | `test/writingHandlersRaiseEvents.test.ts` (`IBIS_STEPS`, `SILENT_BECAUSE`) |

### Data folder

| Rule | Source | Check | Where |
|---|---|---|---|
| A shipped migration never changes or goes away | `AGENTS.md` "Data folder" | Other test "the shipped migrations match their checksums in the lock" | `test/migrations.test.ts`, `test/architecture/migrations.lock.json` |
| Each migration raises exactly one version, numbered without gaps | `AGENTS.md` "Data folder" | Other test | `test/migrations.test.ts` (`checkMigrations`) |
| Every migration has a test with a folder in the old format | `AGENTS.md` "Data folder" | Other test "every migration has a test named after its version" (`v<N>: …`) | `test/migrations.test.ts` |
| A stored shape changes only with a migration | `AGENTS.md` "Data folder" | Architecture test "the stored shapes match the format lock" | `test/architecture/formats.lock.json` (checksums of `src/main/domain/<area>/types.ts`, `version` = number of migrations) |
| A migration makes a backup, can run twice, never throws | `AGENTS.md` "Data folder" | Other test (runner), Review (each migration) | `test/migrations.test.ts`, `REVIEW.md` |
| New fields are optional; old, unknown or broken files read as an empty default | `AGENTS.md` "Data folder", [Rules for data](#rules-for-data) | Other test (`normalize`), Review (new readers) | `infrastructure/persistence/normalize.test.ts`, `REVIEW.md` |
| One lock per file, origin instead of title, one source per fact | [Rules for data](#rules-for-data) | Other test | `test/consistency.test.ts` |
| Background jobs and running practices survive a crash | `AGENTS.md` "Claude integration" | Other test (job worker, running practices), Review (new state) | `presentation/jobs/JobWorker.test.ts`, `infrastructure/practice/FileRunningPractices.test.ts`, `REVIEW.md` |

### Security, Claude and logging

| Rule | Source | Check | Where |
|---|---|---|---|
| Every window is sandboxed with context isolation; no `nodeIntegration`, no `webSecurity: false` | [Security](#security) | ESLint `no-restricted-syntax` on `new BrowserWindow` | `eslint.config.js`, block `src/main/infrastructure`, `src/main/presentation`, `src/main/*.ts` |
| Links leave the app only through `openHttpsLink`, which opens `https://` only | [Security](#security) | ESLint `no-restricted-properties` on `shell.openExternal` | `eslint.config.js`; `infrastructure/electron/externalLinks.ts` |
| The window reaches the main process only through `window.ibis`; input is checked | [Security](#security) | Architecture test (`renderer-contracts-only`), Review (new input) | `REVIEW.md` |
| Parent actions need the password | [Parents' lock](#parents-lock) | Other test, Review (new actions) | `application/behaviors/AuthorizationBehavior.test.ts`, `REVIEW.md` |
| Every Claude call runs with `--setting-sources project` and `--strict-mcp-config`; no call gets `Bash` | `AGENTS.md` "Claude integration" | Other test (`NO_SHELL`), Review (new calls) | `infrastructure/agents/claude/claudeArgs.test.ts`, `REVIEW.md` |
| Every agy process runs in `sandbox-exec`: it reads only the released folders and writes only its episode folder, which is removed at the end | [ADR-034](adr/034-antigravity-runs-in-the-apps-sandbox.md) | Other test (the sandbox itself only on macOS) | `infrastructure/agents/antigravity/agySandbox.test.ts`, `infrastructure/agents/antigravity/AntigravityAgent.test.ts` |
| An agy call gets at most `read_file` and `finish`, never the web, and is ended when it reads the login file | [ADR-034](adr/034-antigravity-runs-in-the-apps-sandbox.md) | Other test | `infrastructure/agents/antigravity/agyArgs.test.ts`, `infrastructure/agents/antigravity/loginGuard.test.ts`, `infrastructure/agents/antigravity/AntigravityAgent.test.ts` |
| Every `agy` call with Ibis' own home runs with `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=true` (`antigravityEnv`), so the login stays in a file and macOS never asks for a keychain. The variable is undocumented; the log of `agy` confirms it with `Using file-based token storage because …` | [ADR-032](adr/032-setup-per-agent.md) | Other test | `infrastructure/agents/detectProgram.test.ts`, `infrastructure/agents/antigravity/AntigravityAgent.test.ts`, `infrastructure/setup/tools.test.ts` |
| A Codex process runs in `sandbox-exec` without the child's folder and the skill store, and starts only its own tool host; its episode folder is removed at the end | [ADR-037](adr/037-codex-through-its-app-server.md), [ADR-040](adr/040-codex-tool-host-and-account-model.md) | Other test (the sandbox itself only on macOS) | `infrastructure/agents/codex/codexSandbox.test.ts`, `infrastructure/agents/codex/CodexAgent.test.ts` |
| `read_file` for Codex reads only the released folders and answers every other path like a missing file | [ADR-037](adr/037-codex-through-its-app-server.md) | Other test | `infrastructure/agents/codex/readFileTool.test.ts` |
| A Codex call is ended at any item that is not on the list of allowed types, and never gets the web | [ADR-037](adr/037-codex-through-its-app-server.md) | Other test | `infrastructure/agents/codex/CodexAgent.test.ts` |
| Every agent adapter passes the same contract tests (JSON, two turns, cancel, time limit, error, setup problems, log) | [ADR-027](adr/027-agent-neutral-seam.md) | Other test | `infrastructure/agents/agentContract.test.ts` |
| The agent changes only when a quota is used up, each agent gets an order at most once, and a recap holds no solution of an open task | [ADR-035](adr/035-the-roster-chooses-the-agent.md) | Other test | `domain/agents/chooseAgent.test.ts`, `infrastructure/agents/roster/AgentRoster.test.ts`, `infrastructure/agents/roster/RosterSession.test.ts`, `application/conversation/IbisHost.test.ts` |
| Skill scripts run only through `run_skill_script`, as a `.py` file directly in `scripts/`, in `sandbox-exec` without network, writing only in the scratch folder | [ADR-029](adr/029-skill-scripts-run-in-the-apps-sandbox.md) | Other test | `infrastructure/skills/scriptPath.test.ts`, `infrastructure/skills/SandboxSkillScripts.test.ts`, `application/skills/queries/RunSkillScript.test.ts` |
| Only the source-search job has web tools, never with file tools, a shell, an MCP tool or the child's folder; its prompt holds no child data | [ADR-021](adr/021-web-sources-only-in-their-own-job.md) | Other test | `infrastructure/agents/claude/claudeArgs.test.ts` (`commonArgs`), `infrastructure/jobs/AgentWork.test.ts`, `application/sources/queries/GetSourceSearchPrompt.test.ts` |
| A homework photo is stored without solutions and private lines; Ibis gets only the transcription | [ADR-036](adr/036-homework-photos-hold-no-solutions.md) | Other test | `domain/material/cleanHomework.test.ts`, `application/material/queries/GetPhotoReading.test.ts`, `test/homework.test.ts` |
| No task, variant, round, worksheet, lesson or new exercise repeats an open homework (14 days from the upload) | [ADR-036](adr/036-homework-photos-hold-no-solutions.md) | Other test, Review (new paths to a task) | `domain/material/homework.test.ts`, the tests next to `ShowTask`, `ShowVariant`, `nextRound`, `CreateWorksheet`, `RecordLessonDraft`, `RecordJobResult`, `REVIEW.md` |
| A lesson holds only app blocks from approved sources of its topic, every block with its source; maths blocks need a fitting check | [ADR-024](adr/024-lessons-are-blocks-written-by-a-job.md) | Other test | `domain/lessons/cleanLesson.test.ts`, `application/lessons/queries/GetLessonPrompt.test.ts` |
| A lesson question unlocks the next part only after a right answer, checked in the main process | [ADR-024](adr/024-lessons-are-blocks-written-by-a-job.md) | Other test | `domain/lessons/LessonBook.test.ts`, `application/lessons/queries/GetLesson.test.ts` |
| A lesson waits for the parents unless their setting or the adults' mode takes it over | [ADR-024](adr/024-lessons-are-blocks-written-by-a-job.md) | Other test | `application/jobs/autoApproval.test.ts`, `application/lessons/commands/RecordLessonDraft.test.ts` |
| A reference sheet holds only blocks without questions from approved sources, at least one rule, within one A4 page; maths examples need a fitting check | [ADR-025](adr/025-reference-sheets-grow-per-topic.md) | Other test | `domain/lessons/cleanReference.test.ts`, `infrastructure/lessons/sheetHtml.test.ts` |
| A reference sheet only grows: each job adds a version, older versions stay for the parents | [ADR-025](adr/025-reference-sheets-grow-per-topic.md) | Other test | `domain/lessons/ReferenceBook.test.ts`, `application/lessons/eventHandlers/ExtendReferenceForNewLesson.test.ts` |
| Reference sheet and glossary are closed during a mock exam | [ADR-025](adr/025-reference-sheets-grow-per-topic.md) | Other test | `application/lessons/mockExam.test.ts`, `application/lessons/queries/GetReference.test.ts`, `application/lessons/queries/GetGlossaryPage.test.ts` |
| File tools (`Read`, `Glob`, `Grep`, `Bash` …) go only into `--tools`, never into `--allowedTools`; a call reads only its working folder and its `--add-dir` folders | `AGENTS.md` "Claude integration" | Other test | `infrastructure/agents/claude/claudeArgs.test.ts` (`commonArgs`), `infrastructure/agents/claude/claudeAsk.test.ts` (`askClaude`), `infrastructure/agents/claude/claudeArgs.test.ts` (`claudeTools`) |
| A find shows the child neither address nor content before the approval, and the address after it only when the parents allowed it | [ADR-021](adr/021-web-sources-only-in-their-own-job.md) | Other test, Review (new views of jobs) | `domain/material/findView.test.ts`, `application/material/queries/ListInbox.test.ts`, `REVIEW.md` |
| The main process checks answers, shows solutions only after the task, accepts only approved tasks or checked variants | `AGENTS.md` "Claude integration" | Other test, Review (new paths) | `domain/practice/checkAnswer.test.ts`, `domain/content/variant.test.ts`, `REVIEW.md` |
| Ibis' plans pass `planRules` | `AGENTS.md` "Claude integration" | Other test | `application/goals/planRules.test.ts` |
| An exam plan has a final pass | `docs/architecture.md` "Ibis" | Other test | `application/goals/finalPass.test.ts`, `application/goals/commands/PlanGoal.test.ts` |
| Own skills change only with `skill-creator` and evals; third-party skills are never edited by hand | `AGENTS.md` "Claude integration" | Review | `REVIEW.md` |
| What our skills and prompts name in a third-party skill exists there; everything in it is used or left out with a reason | `skills/VENDORED.md` "Update" | Other test | `test/vendoredSkills.test.ts`, lists in `test/helpers/vendoredSkills.ts` |
| Every update of a third-party skill has a row in the update log | `skills/VENDORED.md` "Update" | Other test | `test/vendoredSkills.test.ts` |
| The changes while copying apply to every third-party skill | `skills/VENDORED.md` | Other test | `infrastructure/agents/skillStore.test.ts` |
| No `console.*` in `src/main` | [Logging](#logging) | Architecture test | `checkNoConsole` |
| A swallowed error logs a `warn` or has a `// Why silent:` comment | [Swallowed errors](#swallowed-errors) | Architecture test (one-line forms), Review (longer `catch`) | `checkSilentCatches`, `REVIEW.md` |
| The log holds no content, names or raw kid ids | [Privacy](#privacy) | Other test (redactor), Review (new fields) | `test/logging.test.ts`, `REVIEW.md` |
| Text of a conversation is written only at debug and never leaves in an excerpt or the saved log | [ADR-033](adr/033-agent-texts-in-the-log-only-in-debug.md) | Other test, Review (text in other fields) | `infrastructure/logging/logEntry.test.ts`, `logExcerpt.test.ts`, `FileLogFiles.test.ts`, `infrastructure/agents/claude/claudeConversation.test.ts`, `infrastructure/ibis/ToolCallLog.test.ts`; `REVIEW.md` |
| No secrets, no private details from notebooks, the child is never named | `AGENTS.md` "Security" | Review | `REVIEW.md` |

### UI, language and content

| Rule | Source | Check | Where |
|---|---|---|---|
| Icons only from `lucide-react` through `Icon.tsx` (`import type` is fine) | `AGENTS.md` "UI" | ESLint `no-restricted-imports` | `eslint.config.js`, block `src/renderer` |
| Colours in styles only through tokens: no hex, `rgb()` or `hsl()` in a tagged template | `AGENTS.md` "UI" | ESLint `no-restricted-syntax` | `eslint.config.js`, block `src/renderer` |
| Spacing only through tokens | `AGENTS.md` "UI" | Review. Why: a `px` value for a border, a width or a keyframe is not told apart from a spacing by syntax. | `REVIEW.md` |
| No emojis as icons | `AGENTS.md` "UI" | Review | `REVIEW.md` |
| Everything in the repo is English; texts for the child and the parents are German with Swiss spelling | `AGENTS.md` "Language" | Review | `REVIEW.md` |
| A message for a person is a `KidError`; an `Error` is for Claude and the log | [Rules for data](#rules-for-data) | Review. Why: the reader decides, not the syntax; a `throw new Error` is right for Claude. | `REVIEW.md` |
| No teaching content or pre-filled content in code or tests | `AGENTS.md` "Content" | Review | `REVIEW.md` |
| Docs change with a structure or a rule; relative links resolve | `AGENTS.md` "Writing documents" | Other test (links), Review (content) | `test/docsLinks.test.ts`, `REVIEW.md` |

## Rules for data

Five rules apply in the whole code. They replace special cases in single places; new code keeps to them.

1. **Only the main process writes.**
   - The renderer reads files (`data:read`) but never changes a whole file.
   - Every change is a command (`AddSubject`, `FinishPractice`, `MoveMaterial` …) that reads the file fresh.
   - Every file belongs to exactly one lock (`infrastructure/persistence/storage.ts`):

     | Lock | Files |
     |---|---|
     | content (`practiceLock`) | subjects, topics, words, exercises, learning states, material, inbox |
     | plan (`planLock`) | goals, plan, dates, days, worksheets |
     | profile (`profileLock`) | profile; always taken last |

   - A subject is removed in only one place: `CorrectMaterial`, for a subject made only for material when nothing uses it any more, through `SubjectList.materialLeft` and `TopicBook.dropSubject`, together with its topics.
   - Why: no id points to a subject that does not exist.
2. **Origin instead of title.**
   - Every word and every exercise knows the job it came from (`jobId`) and its material (`materialId`).
   - Nothing is looked up by a title.
   - Older folders get the ids once in migration v5.
3. **One source for every piece of information.**
   - Subject, topic, goal, key words and status of a material are only in its job (`inbox/<job>.json`).
   - `material.json` only lists what was uploaded.
   - `application/material/materialEntries.ts` puts both together for the pages.
4. **Check when reading.**
   - `readKidFile` checks every file once (`infrastructure/persistence/normalize.ts`): broken entries are dropped, missing fields get their default value, an unusable file gives the empty default.
   - `JsonJobRepository` checks jobs in the same way when reading. A waiting job without an existing subject counts as a job without a subject.
   - After that, no code checks any more whether something is a list.
5. **The reader decides the language.**
   - Messages for the child and parents are `KidError` in German (`domain/KidError.ts`). `messageFor` in `application/abstractions/Mediator.ts` turns a failed request into the text the window shows.
   - Everything else is a bug in the program or a wrong input from Claude: English, for Claude and the log. The window shows «Das hat nicht geklappt …» (That did not work …) for it.
   - An event for Ibis (`IEventLog`, `infrastructure/events/JsonlEventLog.ts`) never throws. Why: the change is already saved.

`test/consistency.test.ts` runs approving, moving, merging, correcting, withdrawing and new exercises mixed together and checks after every step that the rules hold (every word has a living topic of its subject and knows its job, every material job has exactly one entry …).

## Ibis

Ibis sits on the right of every page (`components/IbisPanel.tsx`). The child can do everything by hand too; Ibis notices and reacts. Ibis guides goals, plan, practice and worksheets:

```mermaid
flowchart LR
  O["Occasion<br/>«Test on 4 Dec.»<br/>(by hand or in the chat)"] --> G["Goal (goals.json)<br/>exam or topic"]
  G -- "first plan by a fixed rule,<br/>then Ibis asks:<br/>«together or you do it?»" --> P["Plan (plan.json)<br/>steps with a date:<br/>Practice · Flashcards · Sheet ·<br/>Mock test · Revise"]
  P --> R["Result<br/>ticked off, with «7 of 9»"]
  R --> A["Ibis adjusts the plan"]
```

### Episodes

Ibis does not have one endless conversation. Every activity is a short Claude conversation of its own, an episode, run by the module «Gespräch» (`src/main/application/conversation/`, ADR-026):

| Episode | When | End |
|---|---|---|
| **talk** (`TalkEpisode.ts`, skill `companion`) | when the app opens, when the child writes to Ibis | after 15 minutes of quiet or 30 turns |
| **practice** (`PracticeEpisode.ts`, skill `practice-session`) | an exercise or mock test on the screen | `finish_session` |
| **Jobs** (`presentation/jobs/JobWorker.ts` drives, `infrastructure/jobs/AgentWork.ts` calls the agent through `IAgent.ask`) | read material, text material, check the scan of a sheet | one answer |

The conversation reaches the agent only through ports:

- `IbisHost` and the episodes decide when a talk starts, ends, writes its note and is warmed up; they keep the panel and write the transcript through `ITranscript`.
- The agent is behind `IAgent.converse`: the roster (`infrastructure/agents/roster/`) chooses the adapter, the adapter adds folder, access and model. The skill names are behind `IAgentWording` (`agentWording.ts`).
- When the quota of the agent is used up in the middle of an episode, the roster opens a session with the next agent. The episode, its tools and its state stay; the new agent gets a recap from `orders.ts`, without the solution of an open task (ADR-035).
- The orders of talk and practice are in `orders.ts`.
- What Ibis may do, and every read of the child's data, is in the use cases in `application/ibis/` (behind `IIbisSessions`: `IIbisHost`, `ITalkEpisode`, `IPracticeEpisode`) and in `Practice`.
- A practice with Ibis starts through `StartIbisPractice` (or `StartPracticeFromTalk`). The child's answers, help and stop go through `ActInPractice`; a form answer goes through `AnswerIbisForm`.
- `test/architecture.test.ts` checks that `application/conversation/` and `infrastructure/ibis/` read no kid data apart from their own logs (`FileJournal.ts` with `journal.jsonl`, `FileTranscript.ts` with `tutor/talk.jsonl`) and use no command or query.

### Memory and transcript

- The memory is in files, not in the conversation.
- At the end of a talk episode, Ibis writes a note into the journal (`journal.jsonl`).
- Every new episode fetches goals, plan, results, journal and the new events with `get_overview`.
- So the column starts empty with the greeting at every app start: the chat is not saved, only the journal carries the knowledge on.

Conversation without a note:

- Every message of a conversation is written at once to `tutor/talk.jsonl` (`FileTranscript.ts` stores, `application/conversation/transcriptRules.ts` decides what a note covers and what goes into the journal).
- When Ibis writes the note, the messages are removed from there.
- If a conversation ends without a note (app closed, crash, update, Claude does not answer), the app writes the last messages word for word into the journal itself: at the end of the conversation or at the next start.
- Why: when closing, the app never waits for Claude.

### Events for Ibis

What the child does by hand (enter an exam, tick off a step …) reaches Ibis through `events.jsonl` (`infrastructure/events/eventFile.ts`; for goals and the plan these are the domain events, see [Mediator and behaviors](#mediator-and-behaviors)).

- If Ibis is there right now, the event goes to Ibis at once. Otherwise it comes with the next summary.
- Events are shown at least once and never lost; they may be shown twice.

```mermaid
sequenceDiagram
  participant Talk as Talk turn
  participant Q as GetTalkOverview
  participant H as IbisHost
  participant E as events.jsonl
  Q->>E: IIbisEvents.peek (read only)
  Q->>Talk: shows events, notes which ones
  Talk-->>H: turn ends well
  H->>E: HandOverIbisEvents → IIbisEvents.drop (by time and text, under the events lock)
  Note over Talk,E: A failed turn or a crash leaves the events in the file; the next overview shows them again.
```

- A leftover `events.taking.jsonl` of an older version is read first and removed with the next hand-over.

### Practice with Ibis

When practising, Claude Code is there the whole time. The renderer decides nothing itself; it is only the face of Ibis.

```mermaid
flowchart LR
  UI["Renderer (Tutor.tsx)<br/>Ibis speech bubbles<br/>task, input<br/>progress, stars"] -- "answer, help, question" --> PE["Main process (application/conversation/)<br/>PracticeEpisode:<br/>checks the answer itself,<br/>remembers everything,<br/>sends the view<br/>MCP server «ibis» (HTTP)"]
  PE -- "view" --> UI
  PE -- "«[app] Answer wrong, accent»" --> CC["Claude Code<br/>skill practice-session<br/>(+ teach, maths)"]
  CC -- "show_task, say, finish_session …" --> PE
```

1. «Mit Ibis» (with Ibis) on a step calls `window.ibis.practiceStart(…)`. The main process starts Claude Code and keeps it open as long as the exercise lasts (`IAgent.converse`; for Claude `startConversation` in `agents/claude/claudeConversation.ts`, format «stream-json»).
2. Claude gets the skill `practice-session` and only the tools of the MCP server `ibis`. The server runs in the main process (`infrastructure/ibis/IbisServer.ts`), only on this computer and only with a secret key per conversation.
3. Claude calls the tools (`presentation/mcp/practiceTools.ts`, each tool one request): `get_learner` (profile, subjects, exams, last exercises), `next_round` (what comes next, in order), `list_tasks`, `show_task`, `show_variant`, `say`, `speak`, `show_solution` and `finish_session`. Every call changes at once what the child sees.
4. The child answers. The main process checks the answer itself (`checkWord`, `checkNumber`) and shows «Richtig» (correct) or «Noch nicht ganz» (not quite yet) at once. Then it tells Claude what happened. Claude answers with a tip or the next task.
5. Claude may only show approved tasks, or **variants** of them (same kind, new numbers). `cleanTask` checks variants, just like exercises from the material.
6. At the end, `finish_session` saves the exercise like any other (stars, learning states) and a short summary for the parents.
7. If Claude does not answer or Claude Code is missing, the page shows this. The child can carry on practising without Ibis, and «Fertig für heute» (done for today) saves what is already done.

During an exercise:

- Ibis speaks right at the task: one speech bubble above the task that always shows the newest message, and a question field below it.
- The chat column steps aside for that time, and messages of the exercise do not go into the chat.
- If Ibis starts an exercise from the chat, the app jumps straight to the exercise.
- Ibis mostly does not comment on correct answers (the app shows «Richtig!», correct), but it does comment on mistakes, help and questions.
- The column belongs to the exercise. At the same time the next talk conversation already starts in the background («warmed up»), so after the exercise Ibis is there at once, hears the result and adjusts the plan (`application/conversation/IbisHost.ts`).

### Planning

Planning together:

- Ibis asks with two small forms in the column:
  - how much time the child has on each day until the exam (`days.json`, 0 = no time);
  - how well the child already knows each topic without answers, or whose rating differs from the answers of the last week: «kann ich» (I can do it), «unsicher» (unsure), «neu» (new) (`ask_self_rating`, saved per topic with a date in `ratings.json`).
- Ibis reads the learning state of the goal's scope first: `get_topic_state` with the goal and the readiness (`application/goals/readiness.ts`) in `get_overview` and `get_workspace`. Both are computed from the items' states, so practice without a goal and earlier exams count, and nothing is stored on the goal.
- Then Ibis spreads the material over the days: never practised things first, then what is in progress, secure things only when due; a mock test, and for an exam the final pass (`finalPass`) one or two days before.
- The limit set by the parents stays the upper bound.

Ibis plans, the app checks:

- `plan_goal` is checked with fixed rules (`application/goals/planRules.ts`): no date in the past or after the exam, free days stay free, at most as many minutes per day as the parents allow.
- An exam plan needs a final pass (`application/goals/finalPass.ts`): its last part one or two days before the exam (any earlier day only when both are free or without time), and when it is two days before, a review or practice step the day before. A plan without a date of its own (Vorhaben) may not have one.
- A final pass runs only on screen with Ibis: no «Allein», no paper, and a returned sheet never ticks it (`domain/goals/stepRules.ts`, `domain/worksheets/pickStep.ts`, `application/practice/defaultArea.ts`).
  - Why: only a round with Ibis over tasks and words (`finalPassRound` in `domain/methods/round.ts`) covers the whole scope; an alone round has only tasks, a sheet only its own tasks.
- The fixed plan is used without Ibis and for the first plan of a new goal. It spreads the work:
  - short practice steps on the school days before an exam, the topics with the most never practised items first;
  - a practice test four days before;
  - the final pass two days before, sized by the scope and the parents' practice amounts, split over up to three days;
  - a review the day before for the mistakes of the final pass;
  - homework becomes a step the day before it is due.

Mock test: the child chooses «Auf Papier» (on paper: a sheet in exam style) or «Am Bildschirm» (on the screen: an exercise in test mode with one try, no tips, solution at the end).

### Worksheets

- Aggregate `domain/worksheets/Worksheet.ts`, made in `application/worksheets/makeWorksheet.ts`.
- Ibis puts sheets together from approved tasks.
- Every practice and revision step also works «Auf Papier» (on paper), mixed practice too.
- Free sheets: in the plan per goal on one topic or mixed; on the subject page mixed from the whole subject.
- Every sheet is saved and has a code (e.g. `A7K`).
- Open sheets are shown under «Heute» (today), all sheets at the goal, and a finished step keeps the link to its sheet.

Handing a sheet back:

1. The sheet comes back as one photo per page.
2. Claude only reads off what the child wrote (skill `worksheet-check`). What Claude gets to see (code, photo, numbered tasks without solutions) comes from the query `GetWorksheetCheckPrompt`.
3. The job worker sends Claude's raw reading to the command `RecordWorksheetCheck`. It judges it with `Worksheet.read` on the sheet of its unit of work and trusts no verdict sent along.
4. The result counts exactly like an exercise (same session, stumbling blocks, stars) and ticks off the step.
   - A free sheet ticks off the next open step with the same topic.
   - A mixed sheet first ticks off a mixed step (`stepForSheet`, rule in `domain/worksheets/pickStep.ts`).
   - If no step fits, it counts as an extra exercise.
5. On a maths sheet with wrong answers, Claude gets a second call (skill `worksheet-check`, "Second step: diagnose"). It names the first wrong step of each wrong task with a label from `domain/practice/mathLabels.ts`.
   - The tasks come from the query `GetSheetDiagnosisPrompt`, the answer goes to the command `RecordSheetDiagnosis`. It never changes the verdict of step 3.
   - A failed diagnosis logs `job.diagnosis.failed`; the sheet stays checked.
   - After a restart the worker does not read a checked sheet again, but still diagnoses it (`WorksheetRecord.diagnosed`).
   - A wrong task on an added photo is diagnosed too: `readAdded` clears `diagnosed`, and `mathMistakes` skips tasks that have a diagnosis.

The result view (`GetWorksheetResult`):

- Each wrong task shows `kidDiagnosis` (the text from Claude, else a fixed one per label), the wrong step and the correction. An empty answer reads «Nicht gelöst».
- `insight` is `pending` only while a check job of this sheet runs and mistakes are undiagnosed. Why: a failed diagnosis must not leave the child waiting.
- `next` names the mistakes (the method brings them first) and the next open plan step whose scope fits the sheet.

### Sheet feedback

The child says what did not fit on a checked sheet (`GiveSheetFeedback`). The feedback is a note (`Note.feedback`) at the topic, and its effects are derived from the notes when they are read ([ADR-031](adr/031-sheet-feedback-is-a-note.md)).

| Reason | Effect | Rule |
|---|---|---|
| `otherWay` | Orders for material, exercises, lessons, reference sheets and diagnoses, `get_learner` and `get_topic_state` carry `schoolWays`. The solution sheet and the solution in a practice show the way at exactly that task. | `domain/workspace/schoolWays.ts`, `SCHOOL_WAY_RULE` in `content/orderRules.ts` |
| `looksDifferent` | A task with a figure gets a revision job. Without a figure, or with a job already open, only the note stays. | `application/material/queueMismatch.ts` |
| `tooHard`, `tooEasy` | The newest wish per topic counts for 28 days: tasks of that level and above (or below) come later, and new exercises get `difficulty`. | `domain/workspace/difficultyWish.ts`, `learnerFacts` |
| `unclear` | New exercises get the task and the child's words as `unclear`. | `GetExercisesPrompt` |

- The child changes and deletes only its own feedback, the parents every note, Ibis only its own notes.
- A note copies the sheet's code and the question. Why: it outlives a removed sheet.
- `OpenWorksheet` renders the solution sheet each time. Why: a way given after the sheet was made must be on it.
- The photo stays in `material/` when its feedback is deleted; `IMaterialStore` has no removal.

### Representations

Figures in tasks are data, not code and not SVG ([ADR-015](adr/015-representations-are-data.md)). The language is described for Claude in `skills/representations/references/language.md`.

```mermaid
flowchart LR
  C[Claude: template + values] --> T[cleanTemplate]
  T --> R[resolveRepresentation]
  R --> S[Scene: primitives + fields with answers]
  S --> K[kidScene: no answers before the end]
  K --> UI[renderer: Representation.tsx]
  K --> P[print: sceneSvg.ts, size in mm]
  S --> A[checkFigure in the main process]
```

| Step | Where | What |
|---|---|---|
| Check | `domain/representations/template.ts`, `TemplateCleaner.ts`, `templateRules.ts` | Rebuilds a template from known keys only; refuses unknown blocks, markup in texts and expressions that are not arithmetic. |
| Expressions | `domain/representations/expression.ts` and its parser and evaluator | A fixed set of operators and functions, with limits on length, depth and steps. |
| Resolve | `domain/representations/resolve.ts`, `SceneResolver.ts`, `geometry.ts` | Checks the values against the params and computes exact primitives in mm and the answer fields with their expected answers. |
| Check answers | `domain/representations/checkFigure.ts`, `domain/practice/checkTaskAnswer.ts` | The kid's answer is a JSON object from field id to value; numbers, words and fractions use the same checks as other tasks. |
| Show | `application/practice/view.ts`, `application/ibis/practiceView.ts` | Send `kidScene`, which carries solutions only once the task is over. |
| Draw | `renderer/src/components/representation/`, `infrastructure/worksheets/sceneSvg.ts` | Both draw the same primitives; the print keeps the size in mm. |

- A task whose template has answer blocks has kind `representation`; its `solutions` are computed (`solutionLine`).
- A variant keeps the template and gets new `values` (`makeVariant`).
- `sceneOf` resolves equal template and values once and keeps the scene in memory (`domain/representations/SceneCache.ts`); the least recently used scene goes first above the limit.
  - Why the key is the content and not the object: every read of `tasks.json` creates new objects. Changed content gives another key, so a scene is never stale.
  - Callers share the cached scene and must not change it.
- A task saved with the older `graphic` (free SVG) still shows it; Claude can no longer send one.
- The pattern templates in `skills/representations/references/examples/` are tested in `test/representationExamples.test.ts`.

### Crash safety

Nothing is left hanging:

| What runs | Where it is kept | After a crash |
|---|---|---|
| Job | A file in the inbox before Claude starts; its `run` (current step, file states, step times) in the same file | Carries on at the next start (`resumeJobs`). The new run starts fresh and keeps where the old one stopped (`run.resumed`). A job that crashed the app three times is marked failed instead of starting again. |
| Cancelled job | `CancelJob` fails the job with «Abgebrochen.» and aborts its Claude call | Nothing to resume. The job worker's later `FailJob` finds the job no longer running and changes nothing. |
| Exercise | `tutor/current.json` (with Ibis) or `tutor/alone.json` (alone) | Saved by `FinishPractice` with `recovered`: what was answered counts, no step is ticked. |
| Conversation | `tutor/talk.jsonl` | Goes into the journal. |

### Without Claude

- The column shows «Ibis macht gerade Pause» (Ibis is taking a break right now).
- Everything still works by hand: the plan by a fixed rule, worksheets by a fixed rule, practising alone.

### Skills

- Our own skills are in the folder `skills/`, the third-party skills in `.agents/skills/`.
- At start the app copies both into the skill store `~/.ibis-tutor/agent-skills/` (only when they or the app version changed, see [Startup](#startup); [ADR-028](adr/028-skills-in-one-agent-neutral-store.md)).
- The store holds each skill as a real folder in `.agents/skills/<name>/`; `.claude/skills` is a link to `../.agents/skills` for Claude Code.
- Every Claude call opens the store with `--add-dir`, so nothing has to be installed on the computer. A skill is named by its folder name (`IAgentWording.skill`).

| Skill | Purpose |
|---|---|
| `material` | read photos, PDFs and texts, recognise subject, topic and key words, make exercises from them |
| `companion` | the tutor next door: greet, plan goals, react to results |
| `practice-session` | lead an exercise: flow, tools, rules, test mode |
| `worksheet-check` | read off a filled-in sheet from a photo (without grading it); in maths, find the first wrong step of the tasks the app marked wrong |
| `teach` | how to learn well: recall instead of re-reading, spaced practice, just difficult enough |
| `teach-in-ibis` | how `teach` runs in Ibis: which tool stands for which file of `teach`, mission questions for a kid, explain only from sources, learning records only with evidence |
| `solve-math-rigorously` | solve and check maths, explain in a child-friendly way, find the first mistake |
| `representations` | rebuild figures from material as templates in the representation language ([Representations](#representations)) |

- `companion` and `practice-session` load `teach` first and `teach-in-ibis` right after it. When the two disagree, `teach-in-ibis` wins.
- `test/skillTools.test.ts` checks that every tool a skill names exists in its kind of session.
- `teach` and `solve-math-rigorously` were written by other people (MIT licence). They lie unchanged in `.agents/skills/`.
- Their source, the steps of an update, the update log and what the app changes when copying are in [`skills/VENDORED.md`](../skills/VENDORED.md).
- `test/vendoredSkills.test.ts` checks the other direction: every mode, playbook, script and file our skills name exists in the third-party skill, and everything new there is used or left out with a reason.
- An agent runs the Python scripts of `solve-math-rigorously` only through the Ibis tool `run_skill_script`, in the app's sandbox (`src/main/infrastructure/skills/SandboxSkillScripts.ts`, [ADR-029](adr/029-skill-scripts-run-in-the-apps-sandbox.md), README "Python for the math scripts").

## Material pipeline

A photo or a text becomes an exercise in eight steps.

```mermaid
flowchart LR
  U["Upload<br/>(Material page)"] --> Q["UploadMaterial<br/>entry + job «running»"]
  Q --> J["JobWorker + AgentWork<br/>Claude + material"]
  J --> R["RecordJobResult<br/>cleanResult, cleanTask"]
  R --> I["Inbox"]
  I --> D["DecideJob<br/>(parents' approval)"]
  D --> C["words.json, tasks.json"]
  C --> P["Üben (practice)"]
```

1. **Upload.** On the **Material** page the child drags photos in or writes down what to learn (`pages/Material.tsx`).
   - The child does not have to choose a subject.
   - What is uploaded together is **one** material (e.g. all pages of a chapter): one entry in `material.json` with all the files (`files`), one job, one approval, one subject and one topic.
   - Coming from a subject or topic page (`#material/<fach>/<thema>`), the material goes there: the job keeps subject and topic (`chosen`), and Claude only finds the rest. Files put on Ibis are always sorted by Ibis itself.
   - What the child or the parents correct counts as chosen too and stays when it is read again.
2. **Preload.** The renderer calls `window.ibis.uploadMaterial(…)` with all files at once; the preload passes it on to the main process.
3. **Queue.** The command `UploadMaterial` checks the file names and subject and topic, saves the files in `material/`, and saves the entry (`MaterialEntry`) and its job with status «running» in one unit of work (`application/material/queueMaterial.ts`).
   - Only after the save does Claude start (`JobQueued` → `StartQueuedJob` → `JobWorker.start`).
   - Claude reads all files of one material in one call.
4. **Read.** The job worker (`presentation/jobs/JobWorker.ts`, with `infrastructure/jobs/AgentWork.ts`; for a text: the command `AddMaterialText`) starts Claude Code with a fixed job and the skill `material`.
   - Claude may only read (`Read`) and use skills.
   - It recognises subject, topic (one of the topics of the subject or a name for a new one), key words and the matching goal.
   - Before approval, subject and key words can be corrected (adults after taking it over, on the Material page).
5. **Clean.** Claude answers with JSON. The job worker sends it as it is (`answer`, plus the pages read) to `RecordJobResult`.
   - The handler cleans it with `cleanResult()` (`domain/material/cleanResult.ts`) and `cleanTask()`, which throw away everything that does not fit, for example a multiple-choice task where the right answer is missing.
   - It reads title, subject and topic with the limits in `readingOf` (`application/jobs/recognise.ts`).
   - It drops invalid language tags and turns listening texts into tasks (`domain/material/listeningTasks.ts`).
6. **Inbox.** The result lands in the **inbox** (`inbox/`). The renderer gets the message «news» and reloads.
7. **Approval.** A parent approves with the password (`DecideJob`). Unsure readings and unchecked maths solutions are shown before: in the approvals tab at once, on the Material page after the password (`needsReview` in `renderer/src/lib/taskReview.ts`), because the review holds the solutions.
   - Only then do words and exercises go into `words.json` and `tasks.json`, each with its topic (`topicId`).
   - A language the subject did not know is shown with its profile and saved with the approval (ADR-038).
   - A new topic is only created at approval; a topic with the same name in the subject is reused.
   - If no subject fits, the parents create a new one at that point.
   - The parents' profile has an overview by subject and topic. The query `GetMaterialOverview` builds it from the repositories; the grouping, solve rate and fallback names are in `domain/material/materialOverview.ts`.
   - For adults (mode «Erwachsene», adults), the main process approves the result itself at once. Without a matching subject it creates one (Claude's suggestion, otherwise the first topic); a subject with the same name is reused.
8. **Practice.** On the **Üben** (practice) page, Ibis (Claude) leads through the exercise (see [Practice with Ibis](#practice-with-ibis)).
   - Without Claude the child practises alone: the main process chooses the exercises (`StartPractice`, from the [round](#learning-methods) of the scope), checks every answer (`SubmitAnswer`), and counts stars and learning states at the end (`FinishPractice`).
   - The page only shows the screen it gets back (`shared/views/practice.ts`).

## Subjects and topics

Every subject has topics (`topics.json`), for example «Dezimalzahlen» (decimal numbers) in maths or «Unité 2» in French. Material, words, exercises and worksheets belong to exactly one topic (`topicId`). Below that there are small key words (`Task.topic`, e.g. «Runden», rounding), as before.

```mermaid
flowchart LR
  S["Subject (subjects.json)<br/>Maths"] --> T1["Topic (topics.json)<br/>Decimal numbers · current"]
  S --> T2["Fractions · current"]
  S --> T3["Angles · finished<br/>(only for revising now)"]
  T1 --> C["inside (topicId):<br/>Material · Words · Exercises · Sheets<br/>Key words: place value, rounding …"]
```

Why topics: Ibis no longer has to read everything of a subject and decide for itself what belongs together. An exercise, a sheet or new exercises that start on the page of a topic stay in this topic (`practiceStart` with `topicId`; `next_round` and `list_tasks` then show only this topic).

### Changing topics

- Claude suggests the topic when reading material.
- On the subject page the child can create topics, rename them, finish them, merge two, and move material into another topic: commands `AddTopic`, `RenameTopic`, `SetTopicStatus`, `MergeTopics`, `MoveMaterial` in `application/topics/commands`.
- Every rule that changes topics lives in the aggregate `domain/topics/TopicBook.ts` (all topics of a kid) and `Topic.ts`.
- Every change goes through a command.
- The job worker (`presentation/jobs/JobWorker.ts`) gets the topics for Claude's prompt through the queries `GetMaterialPrompt` and `GetExercisesPrompt`.
- Exercises and words always move along. When merging, goals and plan steps move too: they follow the domain event `TopicMerged` in the same command (`application/topics/eventHandlers`). Why: topics never call goal code.

### Safe while Ibis works

- See also [Rules for data](#rules-for-data).
- A merged topic is never deleted; it stays with `mergedInto` as a pointer.
- An old id that a running job, an open exercise or a saved exercise still holds leads to the new topic this way (`canonical` in `domain/topics/Topic.ts`). The window gets the result as `liveId` from the query `GetTopics`.
- An exercise may show what it has already listed, even if the material has been moved in the meantime.

### Who belongs to which topic

Every question has exactly one rule, in the domain:

- `domain/topics/Topic.ts` (`canonical`, `sameName`, `cleanName`);
- `domain/topics/scope.ts` (learning area, «enough content», same topic, goal levels);
- `domain/worksheets/sheetTopic.ts` (also the topic of sheet feedback: the task's topic, for a whole sheet the sheet's);
- `domain/practice/repeatStart.ts`.

Application and infrastructure call these rules. The window never computes them; it gets ready results from queries:

| Query or view | Result |
|---|---|
| `GetTopics` | live topics and where every id leads |
| `GetPracticeScopes` (`shared/views/practiceScopes.ts`) | area, counts and enough/thin/widen per way for every step, goal, topic and subject |
| the worksheet list | `currentTopicId` |
| the practice view | `again` |

- `src/shared/views` holds only shapes (rule `views-no-logic`).
- New code with topics uses these rules and does not invent its own.

| Item | Its topic | Rule |
|---|---|---|
| Word, task, material | its `topicId` (the material through its job) | |
| Goal (an exam or a Vorhaben) | its scope `Goal.scope`: `topicIds` (without them the whole subject) and an optional `limit` (see [Goal scope and limit](#goal-scope-and-limit)) | Self-ratings «kann ich / unsicher / neu» (I can do it / unsure / new) belong to the child and the topic, with a date, in `ratings.json`; they count only while the topic has no answers (see [Learning methods](#learning-methods)). |
| Plan step | its `topicId`, always one of the topics of its goal | `stepTopicOf` |
| What is practised | the learning area `practiceScope` (`PracticeScope { topicIds, limit? }`): the topic of the step, otherwise the topics of its goal, otherwise the whole subject, always with the goal's resolved limit | If the topic of the step no longer exists, the topics of the goal apply, never silently the whole subject. |
| Sheet | `sheetTopic`: the one topic its tasks come from now (read from `tasks.json`, `sheetTaskTopics`); if they are all deleted, the topic from the print | |
| Step a returned sheet finishes | its `stepId`, otherwise `stepForSheet`: the next open step whose area contains all the tasks, the narrowest first | A sheet on one topic only finishes a step over the whole subject if it was made for its goal. A free sheet on one topic contains only tasks of this topic. |
| Topic that Ibis created (`fromMaterial`) | if its material leaves it, `TopicBook.leave` decides (`application/topics/leaveTopic.ts`): it stays, it merges into the new topic, or it is removed | See [Topics Ibis created](#topics-ibis-created). |

New material never links itself to a goal. If its topic is not at the goal, Ibis is told (domain event `MaterialNotForGoal`, `application/jobs/decide.ts`) and asks the child (`update_goal`).

### Learning area

What a step practises is its **learning area** (`practiceScope` in `domain/topics/scope.ts`): its topic, otherwise the topics of its goal, otherwise the whole subject.

- Practising with Ibis, alone, on paper, and `next_round`/`list_tasks` with `stepId` all ask the same area.
- A goal only practises topics of its subject (`practiceScope`).
- `inScope(topics, scope, item, kind)` is the one check for words and tasks. The practice keeps its limit (`PracticeInfo.limit`).
- `scopeEnough` tells whether the area is enough for a way (sheet, screen, flashcards, mixed).
- `scopeWays` tells, for every way of a page, whether it is too thin and whether the whole subject would have enough.
- Step card, goal card and Practice page ask the same rule and show the area the same way (`ScopePath`: «Subject › Topic, Topic» or «Subject · whole subject»; in the app «Fach › Thema, Thema» or «Fach · ganzes Fach»).
- The area is never widened silently:
  - If it has too little content, the card says so (or the start tells Ibis).
  - Only a click by the child practises the whole subject this time (`wholeSubject`).
  - This is only for the way that is too thin, and only offered if the subject has enough.
- A sheet or an exercise that the child widens to the whole subject belongs to no goal.

### Topics Ibis created

Whichever way material leaves a topic that Ibis created (moved, other subject, withdrawn, rejected, changed while waiting), one rule applies (`TopicBook.leave`):

1. If content still uses the topic, it stays.
2. If a goal or open step hangs on it, it merges into the new topic if that is in the same subject (goals and steps follow); otherwise it stays.
3. Otherwise it is removed, together with the topics that earlier merged into it.

Whether something still uses the topic is decided in `leaveTopic` on the state of the running command, not on the files:

- content;
- an open practice (`IRunningPractices.peek`, which does not mark it changed);
- a job that is not rejected or failed (`IJobRepository.loadAll`, with the jobs this command changed or added);
- a sheet (`IWorksheetRepository.listOpen`, with the sheets this command changed or added).

So a job the command just rejected or moved no longer counts.

As soon as the child decides about a topic (rename, finish, or put a topic of their own into it, even in an older version), it belongs to the child and is never removed on its own again.

### Many topics

- The child gets a new topic per subject about every two weeks.
- A topic only appears as a card while it is current: new material or an exercise in the last 3 weeks, or an exam is still coming up (`RECENT_DAYS` in the query `GetTopicStats`, the same for «Fächer» (subjects) and «Üben» (practice)).
- The others are folded away under «Frühere Themen» (earlier topics), one line per topic, with a search field from 8 on.
- Nothing is saved for this; practising a topic again brings the card back.
- «Abschliessen» (finish) moves a topic into the list by hand.

### Pages

| Route | Contents |
|---|---|
| `#subjects` | all subjects |
| `#subjects/<fach>` | topics of the subject |
| `#subjects/<fach>/<thema>` | one topic: how well it sticks, what is in it, stumbling blocks, material, sheets, goals |
| `#practice/<Fach>/<Ziel oder Thema>` | the three ways, only in this area (see [Practice page](#practice-page)) |

### Goals and topics

A goal points to topics of its subject (`Goal.scope.topicIds`). It may carry a limit and an exam aim (`Goal.aim`, one sentence, shown on the goal card).

The topic field in the goal form:

- The chosen topics stand as chips in one field. The child chooses a topic from the list or types the name of a new one (`newTopics`); the other topics of the subject stand below as suggestions.
- A typed name counts as the topic of the subject with this name (`sameName`: ignoring upper/lower case and accents), otherwise as a new one.
- Text the child has not yet accepted with Enter stays put. The form only saves when the child presses Enter or deletes the text. Why: nothing is lost silently and nothing is created silently.
- No line of the list is marked until the child chooses with the arrow keys. Enter takes what was typed (the topic with exactly this name, otherwise a new one); in an empty field Enter takes nothing.
- The field stays even with 10 topics, so that text in it can be deleted.

Topics created from the form:

- A new topic is only created when the goal is saved (content lock before plan lock).
- It belongs to the child and is never removed when empty.
- The topic is written first, then the goal that points to it. Why: a goal never points to a topic that is missing; if a later step fails, at most an unused topic stays, which the child can merge.
- Ibis does not create topics this way.

Steps follow their goal:

- An open step belongs to its goal as it is now (`stepTopicOf` in `application/goals/stepTopics.ts`, `PlanStep.align`): same subject, a topic only if the goal still has it.
- This applies when the goal changes, and when a finished or skipped step is opened again.
- Finished steps stay as they were done.
- A topic goal that was only finished because no step was open anymore becomes active again on reopening.
- A deleted goal or a past exam takes no open steps.
- Every step can have a topic (`PlanStep.topicId`). The card shows its area like the Practice page (`ScopePath`).

Other rules:

- When reading material in, Claude sees the topics of the goals (`topicIds`) with the limit text and the aim.
- If material changes the subject, a goal of the old subject falls away.
- Ibis does not link new material to a goal itself. The approval message tells Ibis when the topic is not yet at the goal, and Ibis asks the child (`update_goal`).

### Goal scope and limit

A goal's scope is its topics plus an optional limit (`Goal.scope.limit`).

- `limit.text` holds the child's words and is always kept. Once Ibis resolved it with `resolve_scope` and the child said yes, the limit also holds `kinds`, `materialIds` and `tags`.
- Only a resolved limit narrows (`isResolved`, `inLimit` in `domain/topics/scope.ts`): AND across the filters, OR inside one; a word task counts as a word.
- An open limit (text only) narrows nothing yet. The goal card says «Ibis prüft die Eingrenzung noch», and the event tells Ibis to resolve it.
- A limit that matches nothing, or a part of it that matches nothing, is refused (`checkLimit` in `domain/topics/resolveScope.ts`). Ibis reports a gap; the app never widens it to the topic.
- New words from the child and a change of subject drop the resolution (`Goal.scopeAfter`). A change of topics keeps it only if it still holds everything it names; otherwise it is open again.
- An edit without `scope` (title, date, aim) leaves the limit as it is. Why: only a change of the scope may reopen it, so the resolution never widens by itself.
- Two goals may share words or tasks. Why: learning state lives on the content (ADR-017), never on the goal, so practising once counts for both.
- Migration v9 moves `topicIds` into `scope.topicIds` and the old free lines (`topics`) into an open `scope.limit.text`, so Ibis resolves them.
- Migration v9 also moves «kann ich / unsicher / neu» kept under a free line to the id of the topic the line names; levels under other lines go.
- `update_goal` without `scope.topicIds` keeps the goal's topics. Why: the form sends only what changed, so a topic added meanwhile stays.

### Practice page

- The page «Üben» (practice) shows the active goals at the top.
- Below them, per subject, the current topics as cards: how much is in it, how much was right on the first try, the next exam.
- Earlier topics are folded away. If none is current, the three most recently worked on stand there as cards.
- A click opens `#practice/<Fach>/<Ziel oder Thema>` with the three ways only in this area.
- A goal practises its topics mixed (`PracticeStart.goalId`); without topics, the whole subject.
- If the goal or topic no longer exists, the page says so; if it now lies in another subject, the page follows it.
- The numbers per topic come from the query `GetTopicStats` (view model `shared/views/topicStats.ts`). The window only looks them up (`renderer/src/topicStats.ts`), the same for «Üben» and «Fächer».
- The topic state (`TopicStat.state`) is built by `topicState` (`application/methods/topicState.ts`), the same function as `get_topic_state` and the readiness. Why: one rule for «sicher», so the window, Ibis and the readiness never disagree.
- The child sees three states (nie geübt, in Arbeit, sicher), the phase and, on request, the boxes of the Karteikasten (`components/TopicState.tsx`).
- The parents see each answer per item and the replaced learning records through `GetTopicDetails` (`access: 'parents'`); in mode «Erwachsene» the topic page shows them inline.
- The subject page reads the workspace through `GetSubjectPage`: only active learning records, contacts without how to reach them, only Ibis' notes on this subject. Why: the parents' notes may be personal; they stay in the parents area.

Repeating an exercise:

- Where «Ohne Ibis üben» (practise without Ibis), «Nochmals versuchen» (try again) and the note after an interrupted exercise lead comes from the start of the exercise (`repeatStart` in `domain/practice`, sent as `again` on the practice view; `practicePage` in `renderer/src/lib` only turns it into a page).
- It is the same step, same topic, same goal, never wider.
- The order is everywhere step, topic, goal. A topic wins over a goal that comes along, as on the Practice page, which only knows one.
- An exercise that the child widened to the whole subject counts for no goal.

What Ibis hears about an exercise:

- At the start, at the end, in `lastSessions` (`practised`) and after an exercise alone, the text comes from `scopeText` (`application/topics/scopeText.ts`): goal and topics by name, the same as what is practised, even if the child chose «whole subject».
- `get_learner` counts, in the subject of the exercise, only its area, like `next_round` and `list_tasks`.

Sheets and topics:

- A free sheet ticks off the next open step whose area contains all its tasks, the narrowest first (`stepForSheet`).
- The tasks on a sheet are copies from the print. Their topic is always read from `tasks.json` as it is now (`sheetTaskTopics`, `sheetTopic`), so a printed sheet follows material that was moved.

### Migrations of older folders

| Migration | Effect |
|---|---|
| v5 | Creates a topic «Bisheriger Stoff» (material so far) for every subject with content and attaches everything to it. The child can rename or split it. |
| v6 | Only gives the tasks of old worksheets their topic. Old goals stay without topics, so with the whole subject. |
| v7 | Turns `file` of a material entry into the list `files` and tidies up the jobs (no more `batch`, material jobs without a file of their own). Files uploaded together earlier stay single materials. Why: they were already read one by one and perhaps approved. |

## Subject workspace (teach)

The skill `teach` keeps a workspace of files (mission, resources, learning records, glossary, notes). In Ibis the workspace is the **subject**, and it lives in the app ([ADR-011](adr/011-teach-workspace-is-the-subject.md), [ADR-012](adr/012-one-mission-per-subject.md)).

- Claude never writes these files.
- Each one is an aggregate in the kid folder, read and changed only through MCP tools.
- The terms are defined in [`GLOSSARY.md`](../GLOSSARY.md).

| What | Aggregate (`src/main/domain/…`) | File | Tools (Ibis) | Parents (window) |
|---|---|---|---|---|
| Mission per subject (why, success, frame, not now) or «Später» (later) | `workspace/MissionBook` | `missions.json` | `propose_mission` (form, saved on «Ja»), `get_workspace` | `SetMission` |
| Learning records LR-0001 … (never deleted, superseded) | `records/LearningRecordLog` | `records.json` | `list_learning_records`, `add_learning_record` | `CorrectLearningRecord` |
| Glossary per subject (no vocabulary) | `workspace/Glossary` | `glossary.json` | `list_glossary`, `add_term`, `update_term` | `CorrectTerm` |
| «Use for» lines, reported gaps, contacts | `workspace/SourceNotes` | `sources.json` | `list_sources`, `annotate_source`, `note_gap` | `SetSourcePurpose`, `CloseGap`, `SaveContact`, `RemoveContact` |
| Notes, for the kid or a subject | `workspace/NoteBook` | `notes.json` | `add_note`, `update_note` (own notes only) | `SaveNote`, `RemoveNote`; the child through `GiveSheetFeedback`, `ChangeSheetFeedback`, `RemoveSheetFeedback` |

- **Sources and gaps** are computed in one place (`domain/workspace/sources.ts`). Approved material is a source of its subject and topic; an active topic without a source is a gap.
- Gaps Ibis reports are stored and closed by the parents, never deleted.
- **Objectives** (Lernziele) of a page are kept on the topic (`Topic.objectives`) when the parents approve the material (`application/jobs/decide.ts`). A merge keeps both lists. The `material` skill still calls them `goals` in its JSON.
- **The frame** of a mission is not stored twice: `get_workspace` adds minutes per day and free days from the profile and the book from the subject.
- **A changed mission** (the kid says «Ja» to a new proposal, or the parents change it) writes a learning record of kind `missionChanged` in the same unit of work: `MissionBook.confirm` raises `MissionConfirmed`, and the handler `application/workspace/eventHandlers/RecordFollowsMissionChange.ts` adds the record (ADR-003). `MissionConfirmed` is app-only (`APP_ONLY_EVENTS`). Ibis cannot add that kind.
- `get_overview` and `get_learner` return per subject `mission` (first sentence of the why), `missionPostponed` and `openGaps` (`missionBriefs`).
- The commands raise no domain events for Ibis (ADR-011). Why: Ibis reads the workspace at the start of each talk. Exception: the three sheet feedback commands do, because the child acts by hand (ADR-031).
- A missing file reads as the empty value.
- Migration v8 only renames `Profile.goal` to `about` («Über mich», about me; no mission) and fills the objectives of topics from approved material.

## Security

| Area | Rule |
|---|---|
| Separate worlds | The renderer runs with `contextIsolation` and `sandbox`. It can only call the functions in `window.ibis`. |
| Input checks | The main process checks IDs, file names and images. A stored SVG (avatars, older task graphics) is checked with `safeSvg` (no scripts, no links) and only shown as an `<img>`. |
| Figures from Claude | Claude sends no SVG for tasks, only representation templates. The domain rebuilds them from known keys, refuses markup in texts and unknown formula commands, and limits blocks, repeats and calculation steps per figure. Formulas are rendered by KaTeX as MathML with `trust: false` ([Representations](#representations)). |
| Content Security Policy | In the packaged app, the page may only load its own code. |
| Links | A link leaves the app only through `openHttpsLink` (`infrastructure/electron/externalLinks.ts`), which opens `https://` only. |

### Parents' lock

- The password is only saved as a **hash** (`scrypt`): a fingerprint from which the password cannot be computed back.
- Creating children, approving content and changing settings only work after the password. The parents' profile only opens with it.
- After unlocking, the lock stays open for 15 minutes, and every parents' action extends it, but never past one hour after the password. Why: a child cannot keep it open by clicking.

Mode «Erwachsene» (adults) in `settings.json`:

- There is no lock and no parents' profile.
- Adults learn with a profile of their own (`infrastructure/kids/adultProfile.ts`). `settings.json` → `adultProfile` names it.
- New folders get `kids/default`; older ones keep the profile they used last (migration v3). The other profiles appear again in children's mode.
- The list of children leaves the adults' profile out.
- Approvals run one after the other per profile (`decide` with `locked`).
- Only the parents may switch the mode, except at the very first start (no profiles yet, no password).

### Claude on a leash

- Every job has a fixed system prompt, few tools and the child's folder as its working folder.
- The jobs forbid giving away solutions or asking for private details.
- Claude sees nothing of the Claude setup of the computer (`--setting-sources project`, `--strict-mcp-config`): no foreign skills, plugins, hooks, MCP servers and no `CLAUDE.md` of the parents.
- When practising, the main process decides whether an answer is right, not Claude.
- The renderer only gets the solution once the task is over.
- The MCP server only listens on `127.0.0.1` and only with the secret key of the running exercise.

## Logging

The main process writes one app log for everything it does, readable after a problem in the installed app.

### Location and size

| Property | Value |
|---|---|
| File | `main.log` in the log folder of the system (`app.getPath('logs')`, on macOS `~/Library/Logs/Ibis Tutor/`) |
| Never in | the data folder. Why: it may lie in iCloud or be missing. |
| Override | `IBIS_LOG_DIR=<folder>` moves it (smoke runs, tests). |
| Rotation | At 1 MB the file moves to `main.1.log` and the older ones shift up to `main.4.log`, so at most 5 files remain (`infrastructure/logging/logFiles.ts`). |
| Debug entries | written only with `IBIS_DEBUG` |

### Format

One JSON line per entry:

| Field | Content |
|---|---|
| `t` | time |
| `level` | `debug`, `info`, `warn`, `error` |
| `area` | `startup`, `claude`, `antigravity`, `codex`, `jobs`, `practice`, `migrations`, `updates`, `events`, `requests`, `storage`, `settings`, `setup`, `ibis`, `renderer`, `crash`, `log` (electron-log's own notices), `feedback` |
| `event` | a short stable key such as `job.finished` |
| `fields` | plain values only; timings carry `durationMs` |
| `error` | name, first message line, code, up to 20 stack lines |

Correlation:

- Entries of one job share a `correlationId` (the job id).
- Entries of one practice are linked by `kid` (the pseudonym) and `kind`, since a kid runs one practice per kind at a time.
- One agent call has one `correlationId`, shared by its `claude` entries and the `ibis` entries of its tools and scripts: the id of its episode (a talk, a practice or a job's `call-…`). A call without Ibis tools (avatar, source search, test call) gets its own (`claude-…`).
- `jobId` on `call.started` and `call.finished` leads to the entries of the job; a conversation carries `kid` instead.

### How to log

- Code logs only through `ILogger` (`application/abstractions/ILogger.ts`).
- The adapter `infrastructure/system/ElectronLogLogger.ts` is the only place that knows the package `electron-log` (made for Electron, pure JavaScript, rotation and crash catching built in). Changing the package means changing that one file.
- Modules built at import time use `appLogger` (`SwitchableLogger.ts`), which `index.ts` switches from the console to the file log at start.
- The architecture test forbids `console.*` in `src/main` outside `ConsoleLogger.ts`.

### What is logged

| Area | Entries |
|---|---|
| `requests` | every request: name, actor, duration; failures as `error` |
| `startup` | each start step with its duration (see [Start times](#start-times)) |
| `migrations` | the migrations |
| `jobs` | start, end, failures |
| `updates` | updates, also the messages of `electron-updater` |
| `events` | events that could not be saved |
| `claude` | every agent call: what it is for, the skills it loaded, the files it read, its tokens ([Claude calls](#claude-calls)) |
| `ibis` | every call of an Ibis tool and every skill script ([Tools and scripts](#tools-and-scripts)); conversation failures |
| `crash` | unhandled errors and rejections of the main process |
| `renderer` | errors of the window: `window.onerror`, unhandled promises and React render errors, sent through `window.ibis` → `ReportRendererError`, at most 20 per minute; never through the IPC of `electron-log` |

### Swallowed errors

- A swallowed error logs at least a `warn`, or a `// Why silent: …` above says why it is no error (a queue that only must not stop, a missing file that means «nothing there»).
- The architecture test checks the one-line forms: `.catch(() => {})` (or `=> 0`, `null`, `false`, `[]`, `''`) and an empty `catch {}`.
- A `catch` with a body of several lines is reviewed by hand.

### Privacy

- Above `debug` the log holds no content of the child (answers, wishes, prompts, material text), no names, no tokens.
- Text of a conversation goes only into the field `content` of a `debug` entry ([ADR-033](adr/033-agent-texts-in-the-log-only-in-debug.md)). `toLogRecord` redacts it and cuts it to 2000 characters; at any other level it writes `[hidden]`.
- Entries with `content` never get into a feedback excerpt (`logExcerpt.ts`), also when chosen, or into the saved log (`FileLogFiles.exportTo`).
- Names a model chose (skill, script, tool) are logged only when they match the pattern of such a name, else as `invalid`. Names of the child's files are never logged.
- Fields take only plain values, so no request input or task lands in the log. The requests behavior never logs the input.
- `LogRedactor` replaces kid ids (they start with the first name) by `kid-<HMAC>`, also inside paths (`kids/<id>/`).
- The HMAC uses a random key per install (`log-key` in the config folder, never in the data folder, the log or the saved log). Why: a pseudonym cannot be computed back from a first name.
- The redactor learns the exact ids from the kid folders before the migrations run, from every `kid` field and kid folder path it sees, and from each new kid. The id pattern is only a fallback.
- It also replaces the data folder by `<data>`, the home folder by `~`, and tokens or passwords by `[secret]`.
- Other strings are cut to 300 characters.
- A library error that quotes a snippet of a file can still slip through in its first line; it is cut short.

### Feedback

«Fehler melden» (report a problem) attaches an excerpt (`infrastructure/logging/logExcerpt.ts`): the last 20 warnings and errors and every entry of the last 10 minutes, at most 200 lines, one readable line each, already redacted, without conversation texts. See README, «Feedback».

### Parents' access

- In the settings, «Protokoll» (log) → «Log öffnen» (open log) opens the folder.
- «Log sichern …» (save log) writes all parts, oldest first, into one `.jsonl` file to pass on, without conversation texts.
- The menu **Hilfe** (help) has the same two and «Protokoll anzeigen …» (show log).
- The renderer asks for the parents' password first when the lock is closed (`components/LogMenu.tsx`).

### Log viewer

The log viewer is a second window (`ElectronShell.showLogViewer`, at most one). It loads the same renderer with the hash `#log-viewer` and gets the same guards as the main window (`guardedWindow`).

Reading:

- It reads only through the query `ReadLog` (`application/logging/queries/ReadLog.ts`, parents only).
- `FileLogFiles.records()` parses all parts oldest first with `logRecords.ts`. Broken lines are skipped; parsed parts are cached by size and change time.
- Each entry gets the key `<t>#<n>`, where `n` counts entries with the same time.
- `application/logging/logQuery.ts` filters, groups (`correlationId`, else `jobId`, else `sessionId`) and cuts pages newest first with the cursors `before` (older page) and `after` (live).

The lock:

- Live reads send `live: true` and use the access `parentsQuiet`, so they never keep the parents' lock open.
- The viewer checks the lock on focus and every 30 seconds and hides all entries behind the password when it has closed.
- A lock the menu opened only for «im Finder zeigen» (show in Finder) or «sichern» (save) closes again right after.

Other:

- The window shows only what the log already holds and logs nothing about what is looked at or searched.
- «Fehler melden» there sends the chosen keys to `PrepareFeedback` (`logKeys`, parents only), and `excerptOf` formats exactly those entries.

### Start times

Every start writes a timeline in the area `startup`. Each entry has `msSinceStart` (ms since the process started).

| Entry | Meaning |
|---|---|
| `app.started` | process started |
| `whenReady` | Electron ready |
| `path.ready` | packaged app only: `durationMs`, `fromShell` |
| `startup.step` | one per step of the start (`Startup.run`) with `durationMs`: `migrations`, `settings`, `skills`, then `kids` and `agentCheck`, which run after the window |
| `skills.installed` or `skills.unchanged` | skill store check result |
| `window.created` | window created |
| `window.rendered` | `ready-to-show`: first frame drawn |
| `renderer.firstPaint`, `renderer.dataLoaded` | sent by the window through `MarkStartup` |

- The marks go through `IStartupTimeline` (`infrastructure/system/StartupTimeline.ts`).
- `node scripts/measure-startup.ts` starts the built app several times with `IBIS_SMOKE` and prints them as a table.
- Target on a warm start: window rendered under 1 s, data loaded under 2 s.

### Claude calls

Every agent process the app starts is logged in one place, `infrastructure/agents/shared/agentCallLog.ts`. What differs per agent (model, tokens, tool use) is its `LoggedAgent`: `claude/ClaudeCallLog.ts`, `antigravity/agyCall.ts` and `codex/codexCall.ts`.

| Entry | Level | Fields |
|---|---|---|
| `call.started` | info | `kind` (an `AgentCallKind` such as `material` or `lesson`, or `talk`, `practice`); `agent`; `model` or `default`; `effort` or `default`; `jobId` or `kid`; the access it got as booleans: `readFiles`, `skills`, `scripts`, `web`, `appTools` |
| `skill.loaded` | info | `skill`, `ok`; written when the result of the load arrives |
| `file.read` | info | `place` = `skills`, `kid` or `other`; `file` only for `skills` (path in the skill store); `ok` |
| `call.sent` | debug | `part` = `instructions` or `prompt`; `length`; `content` |
| `call.answered` | debug | one per single call or turn: `length`, `content` |
| `turn.finished` | debug, warn for a failed turn | one per turn of a conversation: `ok`, `durationMs`, the tokens of the turn; `reason` for a failed turn |
| `call.limit` | warn | one per `rate_limit_event` that is not `allowed`: `level` = `warning` or `exhausted`; `resetsAt` as an ISO time when Claude Code sends it |
| `call.finished` | info for `ok` and `cancelled`, warn for the rest | `durationMs`; the fields of `call.started`; `firstEventMs` and `resolvedModel` when the call got that far; `inputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `outputTokens` and `turns`, summed over a conversation; `toolCalls` and `toolErrors`; `exitCode`, `outcome` = `ok`, `cancelled`, `notFound`, `notLoggedIn`, `timeout` or `failed`; `signal` when a signal ended the process; `spawnCode` when it did not start (`ENOENT`, or `folderMissing` when the working folder is missing; no path); `stderrTail`, the last 300 characters of `stderr` without terminal colours; `reason` for every outcome at warn |

- `model` is what the app asks for, often an alias such as `sonnet`. `resolvedModel` is the model id the installed Claude Code chose for it, read from its `init` event, so it is also there after a timeout. An old Claude Code resolves an alias to an old model.
- `reason` is the error message of the agent or the app: at most 300 characters, without web addresses, e-mail addresses and terminal colours. It never holds an answer of the agent; tokens are taken out when the entry is written (`LogRedactor`).
- Codex gets a model only when the parents chose one, else `model` is `default` (`codexCallSettings.ts`). Why: which models exist depends on the account, and Codex refuses any other ([ADR-040](adr/040-codex-tool-host-and-account-model.md)).
- `firstEventMs` is the time until Claude Code's first event, its own `init`. It shows that the program runs, not that the model answered or that the login works.
- An avatar is drawn with `--effort low` (`AgentWork.ts`). Why: at its default effort an older Sonnet can think longer than the 90 s limit before it writes the first character of the SVG. A lesson is written with `--effort high` (`AgentWork.ts`). Every other call takes the effort of the agent settings (`ClaudeAgent.ts`, for jobs and conversations), or the default of Claude Code when none is set.
- An avatar answer without a usable SVG is `call.finished outcome=ok` followed by the warn `avatar.badAnswer` (`AgentWork.ts`).
- The prompt, the instructions and Claude's answer are logged only at debug ([Privacy](#privacy)). In a talk Ibis speaks through the tool `say`, so what the child reads is in `tool.input`, not in `call.answered`.
- Claude Code caches the prompt, so most of what is sent counts as `cacheWriteTokens` or `cacheReadTokens`, not as `inputTokens`.
- The outcome comes from `failureOf.ts` (fixed codes; the window turns them into German text).
- A call that hits its time limit or is cancelled gets `SIGTERM`, then `SIGKILL` after 3 s, and its promise ends at once.
- `IBIS_CLAUDE_LOG` (whole conversations with an agent) stays a separate developer tool and is not part of this log.
- Antigravity writes the same entries in the area `antigravity`, without `cacheWriteTokens`. It has no tool for skills: reading a `SKILL.md` of the skill store is `skill.loaded`. Web addresses and e-mail addresses are taken out of its errors. Why: without a login agy prints an address with one-time codes.
- Codex writes the same entries in the area `codex`. Reading a `SKILL.md` of the skill store with `read_file` is `skill.loaded`. Web addresses and e-mail addresses are taken out of its errors.
- `tool.forbidden` (warn) says that Codex was ended because it used a tool Ibis did not give it, with the item type only (ADR-037).
- `login.read.stopped` (warn) says that agy was ended because it read its login file (ADR-034).
- The roster writes four entries of its own (ADR-035):
  - `agent.locked` (warn): the quota of `agent` is used up; `until`, and `resetKnown` = whether the agent named that time.
  - `agent.switched` (info): `from`, `to`, `reason`, `kind`, `jobId` or `kid`.
  - `agent.none` (warn, area `jobs`): no agent could take the order, with the reason.
  - `agent.usage.failed` (warn): the quota could not be asked for.
- A conversation with Codex ends in the same way as one with Antigravity (next entry); the time in a running tool does not count.
- A conversation with Antigravity ends with `outcome=timeout` when an open turn shows no sign of life for 120 s. Why: without free capacity at Google (HTTP 503) agy waits a minute or more between its tries and reports nothing.

### Tools and scripts

`IbisServer` logs every `tools/call` request in one place, `infrastructure/ibis/ToolCallLog.ts`, so a new tool needs no logging of its own. `SandboxSkillScripts` logs the scripts.

| Entry | Level | Fields |
|---|---|---|
| `tool.finished` | info | `kid`; `kind` = `talk`, `practice` or `job`; `tool`; `access` = `write`, `read` or `none`; `filesRead` and `filesWritten` (names of the kid's JSON files); `bytesIn`, `bytesOut`, `durationMs`, `ok` |
| `tool.input`, `tool.output` | debug | `tool`, `length`, `content`; a picture only as its type |
| `script.finished` | info, warn after a timeout | `skill`, `script`, `args` (count), `exitCode`, `timedOut`, `durationMs`, `stdoutBytes`, `stderrBytes`, `files` and `images` (counts) |
| `script.failed` | warn | `skill`, `script`, `args` (count), `durationMs`, the error: refused, not available or not started |
| `mcp.request.failed` | warn | a request the server could not handle; for broken JSON only `reason`, because the error quotes the text |

- A refused tool call is `info` with `ok: false`. Why: it goes back to Claude, which corrects it.
- An exit code other than 0 is `info`. Why: a maths script uses it to say that a check failed.
- The files come from `infrastructure/system/toolTrace.ts`: `readKidFile` and `writeKidFile` note their file in the running tool call (`AsyncLocalStorage`). Files with another way to the disk (`sessions/`, `inbox/`, `worksheets/`, `material/`) are not listed.
- A tool call whose agent goes away before the answer is logged with `ok: false`.

### Following one call

In the log viewer, the chip on an entry shows only its call. To check from the log that:

| Question | Look for |
|---|---|
| `teach` reads and writes its files through the tools | `skill.loaded skill=teach ok=true`, then `tool.finished tool=add_learning_record access=write filesWritten=records.json ok=true` |
| the maths skill runs its scripts | `skill.loaded skill=solve-math-rigorously ok=true`, then `script.finished script=math_verify.py exitCode=0` and `tool.finished tool=run_skill_script ok=true` |
| what was sent and answered | with `IBIS_DEBUG`: `call.sent`, `call.answered`, `tool.input`, `tool.output` |
| which agent ran, when and for what | `call.started agent=claude kind=lesson jobId=…` and its `call.finished` |

## Startup

The driver `presentation/startup/Startup.ts` runs the start; `compositionRoot.ts` only builds it and hands it, as functions, the start-up housekeeping without an aggregate and the steps bound to infrastructure (`StartupHousekeeping` in `presentation/startup/Startup.ts`, for example `migrate`, `installSkills`, `removeLeftoverTemp`, `toJournal`) (ADR-016).

Before the window, only what the first page reads runs:

1. The migrations. Data is read only after them.
2. The settings (the theme).
3. The skill store check. `installSkills` (`installSkillStore`) writes `agent-skills/` again only when the app version, the skills or the venv changed, or a file is missing or changed (judged by its size and modification time). The stamp `agent-skills/.install.json` is written last, so a copy cut off by a crash is made again.

Then the window opens. `index.html` paints a calm loading screen before any script runs; React shows the same one until the kids and settings are there.

Behind the window, in parallel:

| Task | What it does |
|---|---|
| The kids (`prepareKids`) | Per kid, in parallel, the old steps in their order: temp folder, appointments, the two practice recoveries, journal.<br>`KidGate` (`presentation/startup/KidGate.ts`) holds every request of the kid and of Ibis that carries a `kidId` until the kid list is read and that kid is prepared, so nothing reads a practice before its crash recovery.<br>Requests of the app itself (`app`) are not held: the preparation sends them. |
| The PATH | `fixPath` reads the login shell's `PATH` with an asynchronous child process (packaged app only, 5 s limit).<br>The Claude Code and Python check, every Claude call (`askClaude`) and every new Ibis talk (`IbisSessions`) wait for it through `setPathReady`/`whenPathReady` in `system/shellPath.ts`; the window and the first page's data do not.<br>The check's result reaches the window when it is there.<br>Only at the very first start does the window wait for the check (setup screen); later starts show the app at once and a problem in Ibis' panel. |
| Updates and jobs | Updates start. Jobs resume once all kids are prepared and the PATH is ready. |

## Technologies

| Technology | Role in Ibis Tutor |
|---|---|
| **Electron** | Turns the web UI into a desktop program. It bundles a browser (Chromium) and Node.js, so the app looks like a web page but may save files and start other programs. VS Code and Discord are built with it too. |
| **React** | Builds the user interface from **components** (`<Sidebar>`, `<Practice>` …). When the data (the **state**) changes, React redraws the affected parts. |
| **TypeScript** | JavaScript with types. The shape of data is declared (for example «`stars` is a number»), so the editor flags a typo before the app runs. |
| **Vite** | Builds and starts the user interface: turns TypeScript and JSX into JavaScript the browser understands, with hot reload during development. |
| **electron-vite** | Vite for all three parts: builds main process, preload and renderer at the same time and starts Electron. |
| **next-yak** | Styling: CSS next to the component (``styled.button`…` ``), turned into a real CSS file at build time, which is why it is fast. Colours come from the **design tokens** (`theme/tokens.css`), as in the DM tool. |
| **Claude Code** | The model behind Ibis. The app starts `claude -p` with a fixed job and tightly limited tools. When practising, Claude stays open and leads through the whole exercise. Besides that it reads photos, makes exercises, draws avatars and answers questions. |
| **MCP** | The Model Context Protocol lets Claude use the tools of other programs. Ibis Tutor offers tools of its own (`show_task`, `say` …), built with `@modelcontextprotocol/sdk` and `zod`, as in Magpie. |
| **Skills** | Instructions for Claude in Markdown (`skills/…/SKILL.md`). Claude reads a skill before it starts the work. |
| **Node Test Runner** | Automatic tests. `npm test` checks the logic, for example whether «la soeur» counts as right or whether the plan keeps the daily limit. |
