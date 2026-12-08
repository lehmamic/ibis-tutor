# Ibis guides everything: learning goals, study plan, practice and worksheets

Date: 2026-11-30 · Status: waiting for approval

## Why

Ibis (Claude Code) should be like a tutor who sits next to Levin, for everything he does in the app, from start to finish. It starts with a reason, for example «Ich muss Dezimalzahlen-Stellenwerte üben» (I need to practise decimal place values) or «Am 4.12. habe ich eine Französisch-Prüfung» (I have a French exam on 4 Dec.). Ibis plans with him and guides him through the learning up to the exam.

Today the parts hang in the air:
- The study plan is recalculated by a fixed rule every time the app opens (`makeStudyPlan`) and is not stored.
- Nothing remembers what is done. A practice session does not know which goal it belongs to.
- Worksheets are put together at random and are not stored. A scan ends up as new material in the inbox, instead of being compared with the sheet it comes from.

## Goals

1. **Ibis is always there.** An Ibis column on the right of every page. Ibis knows the open page and can act on it.
2. **Levin can also do everything himself**, for example add an exam, tick off a step or practise alone. Ibis notices these changes and reacts to them.
3. **Learning goals are the core.** A learning goal is an exam (with a date) or a topic (without a fixed date). Ibis plans steps for it and adjusts the plan after every result.
4. **Everything counts in the plan.** Practice with Ibis, the flashcard box, worksheets and practice tests are steps. Every step has a status and a result.
5. **Worksheets on request and from the plan.** Ibis puts them together to fit the plan and stores them. The returned sheet (photo or scan) is compared with exactly this sheet. The result counts like a practice session.
6. **When the app opens**, Ibis greets Levin and says what is due today.
7. **Easier to add material:** Besides photos and PDFs, you can also type topics and examples as text. Ibis finds the subject and topic itself, and you only correct it if needed.
8. **Overview for the parents:** The study material is sorted by subject, topic and exam.

## Non-goals

- No new learning content without approval from the parents. As before, only approved tasks and words are allowed, or variants of approved tasks.
- Ibis does not solve homework.
- No account, no cloud, no sync between devices.

## What it must not be (anti-goals)

- **Ibis blocks the app.** Without Claude, or while Ibis is thinking, everything must work by hand.
- **Ibis talks too much.** Short sentences, not a comment on every click.
- **The conversation gets too big.** Ibis then gets slow and forgets things in ways we do not control.
- **Private details end up in files or in Claude jobs**, for example a name on the scanned sheet.

## Frame

- Claude Code runs through the subscription. Cost does not matter, but the start time of about 10 seconds does.
- All rules from `AGENTS.md` apply, especially:
  - Security: only `window.ibis`, the main process checks everything.
  - English for code, tools and instructions to Claude.
  - Isolated Claude calls.
  - Automatic migration of the data folder.
- Existing parts are reused: the MCP server `ibis` in the main process (`src/main/tutor/`), `TutorSession`, `startConversation`, `cleanTask`, `worksheetHtml`, the answer check in `src/shared/check.ts` and the plugin skills.

## Approaches

The question was how to cut Claude's work into conversations.

1. **One long conversation per day.** Claude Code summarises by itself when it gets too big. This is the simplest, but we do not control what gets lost, and a crash deletes everything.
2. **Short conversations per activity, the memory lives in files. (chosen)** Each activity is its own small conversation (an «episode»). Learning goals, plan, results and a learning journal are files in the child's folder. Each new episode gets a short summary of them. The conversation stays small, survives a crash and follows the Magpie principle.
3. **Like 2, plus a permanent background conversation that steers the episodes.** This means double work, and the background conversation grows anyway.

Chosen by Michael: way 2. For the interface he chose a mix: Ibis is always there (like «Ibis first»), but you can also enter everything yourself (like «Pages first»).

## Decisions

### Interface (by Michael)

- On the right of every page, a fixed Ibis column with speech bubbles and an input field. It replaces the floating chat «Frag Ibis» (Ask Ibis) and the Ibis column of today's practice page.
- The pages stay, and everything can be done by hand.
- The interface may be rebuilt freely. Today's version was a first draft. Use the skill `ui-ux-pro-max` for the rebuild.

```
┌────────────┬──────────────────────────────────┬──────────────────────┐
│ Heute      │  Lernplan · Französisch-Prüfung  │ 🦉 Ibis              │
│ Lernplan   │  4.12.  ▓▓▓▓▓░░░ 5 von 8 Schritte│ Salut Levin! Heute:  │
│ Üben       │  Mo  ✓ Wörter Familie (Ibis)     │ 15 Min. Wörter, dann │
│ Material   │  Mi  ✓ Arbeitsblatt 1, korrigiert│ das Blatt vom Montag │
│ Fächer     │  Do  ▶ Begleiter le/la/les       │ zurückgeben.         │
│            │  Sa  ○ Probeprüfung              │ [Los geht's]         │
│            │                                  │ ──────────────────── │
│            │                                  │ Schreib Ibis …       │
└────────────┴──────────────────────────────────┴──────────────────────┘
```

### Cutting conversations (by Michael: way 2)

There are two kinds of episodes, plus one-off jobs:

| Kind | When | Tools | End |
|---|---|---|---|
| **talk** | when the app opens, and whenever Levin writes in the Ibis column or does something Ibis should react to | goals, plan, worksheets, open pages, `say`, `note` | after 15 minutes without activity, after about 30 turns, or when a practice session starts |
| **practice** | one practice session for one step (today's `TutorSession`) | today's practice tools | `finish_session` |
| **Jobs** (one-off, `askClaude`) | read material, check a worksheet scan, avatar | as today | one answer |

- **End of an episode:** Ibis writes two to three lines into the learning journal with the tool `note`. The app asks for this before it closes the episode, like Magpie does when it closes a session.
- **Start of an episode:** Ibis gets a short summary with `get_overview`:
  - profile
  - active learning goals with the steps of today and the next days
  - the last 10 or so journal entries
  - the last results
  - the open page
  - events since the last episode
- **Warming up:** The next talk episode starts in the background while Levin practises. This way he does not wait 10 seconds afterwards.

### What Levin does by hand, and how Ibis notices

- Every change by hand creates an app event: exam added, step ticked off or moved, material approved, sheet returned.
  - If a talk episode is running, the event goes to Ibis as an `[app] …` message.
  - Otherwise it is written to `events.jsonl` and comes with the next summary.
- Changing the page does **not** start a turn of its own. The open page is only put in front of the next message.

### Data (new files in the child's folder)

- `goals.json`: learning goals. Fields: `id`, `title`, `subject`, `kind` (`exam` | `topic`), optional `appointmentId` for an exam, optional `targetDate`, `topics` (keywords), `status` (`active` | `done` | `dropped`), `created`.
- `plan.json`: steps across all learning goals. Fields:
  - `id`, `goalId`, `date`, `minutes`, `title`, `focus` (topics or stumbling blocks)
  - `kind`: `practice` (with Ibis), `flashcards`, `worksheet`, `practiceTest`, `review` or `homework`
  - `status`: `open`, `done` or `skipped`
  - `result`: optional, with `right`, `total` and a link to the practice session or the sheet
- `worksheets/<id>.json` with the PDF next to it. Content:
  - the tasks as a fixed copy, with solutions and with variants
  - `goalId` and `stepId`
  - `status`: `created`, `returned` or `checked`
  - after checking: the result per task
- `journal.jsonl`: the notes from Ibis, one per line (date, kind, text of at most 500 characters).
- `events.jsonl`: app events that no episode has seen yet.
- `sessions/*.json` gets the optional fields `goalId`, `stepId` and `worksheetId`. A checked worksheet is stored as a session with `mode: "worksheet"`. This way it counts for stars, stumbling blocks and the flashcard box like any practice session.
- `appointments.json` stays as it is. An exam learning goal points to its appointment.

### Plan: Ibis suggests, the app checks

- Ibis writes the plan with the tool `plan_goal`: the steps of one goal from today on. Steps that are already done stay.
- The main process checks the suggestion with fixed rules and reports errors back as tool errors:
  - no date in the past, none after the exam
  - free days stay free
  - at most `maxMinutes` per day, added up over all goals
- Without Claude, today's rule from `makeStudyPlan` creates steps for a new exam learning goal. This way the app stays useful even without Ibis.
- Levin can tick off, move or skip steps by hand.

### Worksheets

1. **Create:** Levin asks Ibis for one, or a plan step `worksheet` is due. With `create_worksheet`, Ibis chooses the tasks: approved tasks or checked variants of them (`cleanTask`), fitting the focus and level of the step. The app stores the sheet, prints the PDF (`worksheetHtml`) and opens it. The sheet shows a short code (e.g. `A7K`), so that a scan can be matched to the right sheet.
2. **Return:** On the sheet or on the step there is the button «Blatt zurückgeben» (Return sheet). It accepts a photo or PDF, no longer through the page Material.
3. **Check:** This is a one-off job with the new skill `ibis:worksheet-check` and, in maths, `ibis:solve-math-rigorously`. Claude reads the photo and returns, per task: the answer it read, whether it is right, the kind of mistake and whether it is unsure.
   - Where possible, the main process checks the answers that were read once more with `check.ts`.
   - Ibis then asks Levin about unsure spots in the talk episode.
4. **Result:** The step is done, the sheet is stored as a session, and the plan is adjusted. Checking needs no approval from the parents, because no new content is created. Names or other details from the sheet are not taken over.

### Tools of the talk episode (MCP server `ibis`, English)

- **Overview and reading:** `get_overview`, `list_tasks` and `list_due_words` (already there)
- **Goals and plan:** `add_goal`, `plan_goal`, `update_step` (tick off, move, skip)
- **Practice:** `start_practice(stepId?)` hands over to a practice episode.
- **Worksheets:** `create_worksheet`, `list_worksheets`
- **Material:** `add_material_text`
- **Page and conversation:** `open_page(page)`, `say`, `note`

The practice episode keeps its tools and gets `stepId` and `goalId`. `finish_session` ticks off the step.

### Skills

- `ibis:practice-session` stays.
- New is `ibis:companion` for the talk episode: greet, create goals, plan using learning techniques (spreading out, recalling, mixing, practice test before the exam), talk little, always offer a next step.
- New is `ibis:worksheet-check` for the scan job.
- All skills in English.

### Without Claude

- The Ibis column shows «Ibis macht gerade Pause» (Ibis is taking a break).
- Everything by hand keeps working: create a learning goal (plan by the fixed rule), tick off steps, practise alone, worksheet by the fixed rule.
- A returned sheet waits until Ibis is back.

### Material and parent approval *(by Michael)*

- **Input:** On the page Material, or in the Ibis column (drag a photo in or write text). You can
  - upload photos or PDFs, as before,
  - or enter **text**: topics and examples, for example «Dezimalzahlen, Stellenwerte bis Tausendstel, z.B. 3.456 = 3 E + 4 z + 5 h + 6 t». A text goes through the same job as a photo.
- **No subject in advance:** The material job finds the subject (from the child's subjects), the topic or topics and the matching learning goal or exam, if one fits.
  - The result shows what it found («Mathe · Dezimalzahlen · Prüfung 12.12.»).
  - Levin and the parents can correct it before approval.
  - If no subject fits, the job suggests one. The parents create a new subject at approval.
- **Approval:** New content still only goes into the practice after the parents' password. This also applies to text that Levin types.
- **Overview for the parents** (in the parents' area): the study material by subject → topic → exam or learning goal. For each entry you see
  - source (photo, PDF or text) and date,
  - what came out of it (number of words and tasks),
  - the approval status and how well Levin solves the tasks from it.
  - The parents can change subject, topic and assignment there, withdraw material and approve what is still waiting.
- **Data:**
  - new index `material.json`: one row per material with `id`, source (`file` or `text`), `subject`, `topics`, optional `goalId`, `status`, counters and `created`
  - Tasks and words get the optional fields `materialId` and `topic` (words)
  - At start, the app creates index rows once for existing entries in the inbox. This is safe to repeat.
- **Ibis:** The talk episode gets the tool `add_material_text`, which starts a material job from text. When a job is finished, this is an event for Ibis («Dein Blatt ist gelesen, Mama oder Papa muss es noch freigeben» (Your sheet has been read, Mum or Dad still has to approve it)).

### Appointments, goals and homework *(decision of the draft)*

- **Adding an exam by hand** *(by Michael)*: The app creates an exam learning goal at once, with a first plan by the fixed rule. This way nothing is lost. Then Ibis asks in the column whether Levin wants to work out the goal together with Ibis (topics, what is hard, when he has time) or whether Ibis should plan it alone. Levin answers with a button. For this, `say` gets optional answer buttons (`options`), and a click goes back to Ibis as a message from Levin.
  - «Zusammen» (Together): Ibis has a short planning talk and then writes the plan with `plan_goal`.
  - «Mach du» (You do it): Ibis plans alone with `plan_goal` and says in one sentence what came out.
  - Without Ibis, the first plan stays.
- **Adding an exam through Ibis:** `add_goal(kind: exam)` also writes the appointment.
- **Homework:** It stays appointments. A step `homework` without a learning goal is made from it, so `goalId` is optional.
- **Existing appointments:** At start, the app creates a learning goal for every future exam without one and a step for every homework. This happens only once per appointment and is safe to repeat. So the plan is not empty after the update.

### Results, plan and the Ibis column during practice *(decision of the draft)*

- **Who owns the column:** Always exactly one episode. During a practice session it belongs to the practice episode. Ibis answers questions about the plan there briefly, or takes them into the time after the practice.
- **After a practice session or a checked sheet,** the warmed-up talk episode takes over. It gets the result as an event, adjusts the plan with `plan_goal` and says so in one sentence. There is no third, invisible kind of Claude run.
- **Practising alone** for a step also ticks off the step.
- **Unsure spots on a sheet:** The sheet counts as `checked` at once, and the session is stored. Unsure tasks do not count yet. If Levin clears them up later with Ibis, the result is added.
- **Practice test (`practiceTest`)** *(by Michael: Levin chooses the medium)*: When the step is due, Ibis asks with two buttons «Auf Papier» (On paper) or «Am Bildschirm» (On screen). Without Ibis, the same two buttons are right on the step.
  - Paper: a worksheet in exam style, without hints and with a time limit. Return and check work like for any sheet.
  - Screen: a practice episode in exam mode (`mode: "test"`). There is no help button, no hints and no feedback per task, only a time display. Solutions and results come only at the end. `TutorSession` and `ibis:practice-session` get this mode for it.
  - Both ways store their result the same way (session with `mode: "practiceTest"`) and tick off the step.
- **`review` steps** are a short practice episode with the mistakes from the last practice sessions and sheets.
- **«Acting on the page»** means `open_page(page, focus?)`, that is, open a page and highlight a step or a sheet, plus the data tools. Ibis does not fill in forms.

### Scan and private details *(decision of the draft)*

Photos of notebook pages already go to the material job today. New rules:
- The worksheet no longer shows a name, only an empty line to fill in.
- The check job must not return any names or details from the sheet.
- The app only takes the expected fields from the answer.

The picture is not cropped.

### Interruptions *(by Michael)*

Nothing may be left hanging after a crash or when the app is closed.
- **Background jobs** (read material, text material, check a worksheet scan) are stored as a file before Claude starts. At the next start, all interrupted jobs continue automatically, as `resumeJobs` already does today for material. After 3 tries, a job counts as failed and gets the button «Nochmals versuchen» (Try again).
- **Episodes:** An interrupted practice session is reported as an event at start. Tasks that were already answered are stored as a session, and Ibis offers to carry on. An interrupted talk episode needs nothing, because its memory lives in the files.
- **Test:** For every kind of job there is a test that picks up an interrupted job again at start.

### Migration

Only new files and optional fields are added. Existing files do not change their format, so no migration step is needed. Every new reader returns a default value if a file is missing or broken. *(Decision of the draft. The versioned migration mechanism stays its own task «Ibis Studio: versionierte Migrationen für den Datenordner einbauen» (^tiab).)*

## Left to the builder

- **Looks:** Colours, spacing and page layout, with `ui-ux-pro-max`, within the tokens. Whether «Termine» (Appointments) and «Arbeitsblätter» (Worksheets) stay their own pages or move into the study plan (suggestion: into the study plan).
- **Small rules:** exact limits (turns per episode, idle time), default length of steps and the format of the sheet code.
- **Texts:** prompts and skill texts.
- **Order of building:** suggestion:
  1. Data and plan
  2. talk episode with the Ibis column
  3. Tie practice to steps
  4. Worksheets with scan
  5. Polish the interface

## Checking

- **Tests per MCP tool** in `test/`, including the error cases:
  - plan breaks a rule
  - variant is wrong
  - sheet code is unknown
- **Tests for the logic:** the plan check and the merging of scan results.
- **Live script against the real Claude Code** (like the practice test): create goal → plan → practice → worksheet → scan of a test sheet filled in by ourselves → plan adjusted.
- **UI self-test:** screenshots of the most important pages with the Ibis column.
