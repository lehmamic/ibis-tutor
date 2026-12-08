# Ibis begleitet alles – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ibis (Claude Code) accompanies the kid through everything: learning goals → saved plan → practice, flashcards, worksheets with scan check → adjusted plan, with an Ibis column on every page and everything also doable by hand.

**Architecture:**
- All state lives in files in the kid folder.
- Claude works in short episodes: `talk` for planning and chatting, `practice` for an exercise session. Both talk to the MCP server `ibis` inside the main process. Each episode starts from a compact overview and ends with a journal note.
- One-shot jobs handle material, text material and worksheet scans. They are resumable after a crash.
- The main process validates everything Claude proposes: plan rules, `cleanTask`, answer checks.

**Tech Stack:** Electron, React, TypeScript (strict, erasable syntax only), electron-vite, next-yak, `@modelcontextprotocol/sdk` + zod, Node test runner, Claude Code CLI (stream-json).

**Spec:** `docs/superpowers/specs/2026-11-30-ibis-guides-everything-design.md`

## Global Constraints

- **Language:**
  - Code, identifiers, comments, MCP tool names, descriptions and parameters, system prompts and skills: English, simple words (Levin reads along).
  - Everything the kid or parents read: German, Swiss spelling (ss).
- **Claude calls:** Every call goes through `commonArgs` in `src/main/claude.ts`, which sets `--setting-sources project`, `--strict-mcp-config`, `--plugin-dir` and `disableAllHooks`.
- **Renderer access:** The renderer talks to main only through `window.ibis`. Main validates ids, file names, texts (length limits) and everything Claude sends.
- **Content:** No new learning content without the parents' password. Only approved tasks and words, or variants of approved tasks validated by `cleanTask`.
- **Styles:** In `*.styled.tsx` or `styled` blocks, using only the tokens from `theme/tokens.css`. Use the `ui-ux-pro-max` skill for UI work.
- **Data folder:**
  - Only new files and optional fields.
  - Every reader returns a default when a file is missing or broken.
  - Startup sync jobs must be idempotent.
- **Crashes:** Nothing hangs after a crash. Jobs resume, a practice session is saved and offered again.
- **Before each commit:** `npm run typecheck`, `npm test` and `npm run build` must pass.
- **Commit messages:** one lowercase sentence, a single `-m`, no trailer.

## Review Focus

1. **Claude proposes a plan step on a free day, after the exam, or over `maxMinutes`.**
   - Expected: a tool error naming the rule; nothing is saved.
   - Test: Task 2, `validatePlan` cases.
2. **The app crashes during a practice session.**
   - Expected: at the next start, the answered tasks are saved as a session, and Ibis offers to continue.
   - Test: Task 8, the "interrupted practice is saved at start" test.
3. **A scan belongs to no known sheet, or Claude returns answers for task numbers that do not exist.**
   - Expected: the unknown items are ignored, and an unknown sheet code is a clear failure.
   - Test: Task 10, the `mergeCheck` cases.
4. **The kid does things by hand while Ibis is thinking** (adds an exam, ticks off a step).
   - Expected: the events queue and reach Ibis after its turn; nothing is lost.
   - Test: Task 4, the host queue test.
5. **Claude is not installed or not logged in.**
   - Expected: the panel says "Ibis macht gerade Pause". Goals get the rule-based plan, worksheets the rule-based tasks, practice works alone.
   - Test: Task 4 (host fallback) and Task 3 (fallback plan on `addGoal`).

---

### Task 1: Types and file storage for goals, plan, journal, events, worksheets, material

**Files:**
- Modify: `src/shared/types.ts`
- Create: `src/main/learning.ts`
- Test: `test/learning.test.ts`

**Interfaces – Produces:**

New types in `types.ts`:
- `Goal = { id; title; subject; kind: "exam" | "topic"; appointmentId?; targetDate?; topics: string[]; status: "active" | "done" | "dropped"; created }`
- `StepKind = "practice" | "flashcards" | "worksheet" | "practiceTest" | "review" | "homework"`
- `PlanStep = { id; goalId?; subject; date; minutes; kind: StepKind; title; focus: string[]; status: "open" | "done" | "skipped"; medium?: "paper" | "screen"; result?: { right: number; total: number; sessionFile?: string; worksheetId?: string }; doneAt? }`
- `WorksheetRecord = { id; code; subject; goalId?; stepId?; title; test: boolean; tasks: Task[]; created; status: "created" | "returned" | "checked"; scan?: string; check?: WorksheetItemResult[] }`
- `WorksheetItemResult = { n: number; read: string; correct: boolean | null; tag?: string }`. `correct: null` means unsure.
- `JournalEntry = { at; kind: "talk" | "practice" | "worksheet" | "app"; text }`
- `IbisEvent = { at; text }`
- `MaterialEntry = { id; source: "file" | "text"; file?; text?; subject; topics: string[]; goalId?; jobId; status: JobStatus; words: number; tasks: number; created }`

Changes to existing types:
- `Session`: add optional `goalId`, `stepId`, `worksheetId`. `mode` adds `"worksheet"`.
- `Task` and `Word`: add optional `materialId`. `Word` adds optional `topic`.
- `Job`: add optional `materialId`, `text`, `topics`, `goalId`, `suggestedSubject`.
- `KidFiles`: add `"goals.json": Goal[]`, `"plan.json": PlanStep[]`, `"material.json": MaterialEntry[]`. Add them to `ALLOWED_FILES`.

In `learning.ts`:
- `newId(prefix: string): string`. Unique within the process, even when called twice in the same millisecond.
- `appendJournal(kidId, e: Omit<JournalEntry, "at">): Promise<void>` and `readJournal(kidId, last = 10): Promise<JournalEntry[]>`. File `journal.jsonl`; skip broken lines.
- `pushEvent(kidId, text): Promise<void>` and `takeEvents(kidId): Promise<IbisEvent[]>`. File `events.jsonl`; `takeEvents` reads, then empties the file.
- `readWorksheet(kidId, id): Promise<WorksheetRecord | null>` and `writeWorksheet(kidId, w): Promise<void>`. Files `worksheets/<id>.json`; the id is checked with `/^ws-[a-z0-9-]+$/`.

- [ ] Write tests:
  - `readJournal` returns the last N entries and skips a broken line.
  - `takeEvents` returns the events and empties the file.
  - `readWorksheet` rejects `../x`.
  - `newId` gives 1000 unique ids in a loop.
- [ ] Run `npm test`. Expected: FAIL (module missing).
- [ ] Implement the types and `learning.ts`.
- [ ] Run `npm run typecheck && npm test`. Expected: PASS.
- [ ] Commit: `add storage for goals, plan, journal, events and worksheets`.

### Task 2: Plan rules (shared, pure)

**Files:**
- Create: `src/shared/plan.ts`. The rule logic moves here from `src/renderer/src/lib/studyPlan.ts`, which is deleted.
- Modify: `src/renderer/src/pages/Plan.tsx` and `Overview.tsx` (imports only, until Task 12)
- Test: `test/plan.test.ts`. Move the study-plan test from `logic.test.ts` here.

**Interfaces – Produces:**
- `validatePlan(input: { today: string; maxMinutes: number; freeDays: number[]; steps: PlanStep[]; otherSteps: PlanStep[]; deadline?: string }): string[]`
  - Returns German-free English error lines for Claude (e.g. `"2026-12-06 is a free day"`); an empty list means OK.
  - Rules:
    - date ≥ today,
    - date < deadline (if any),
    - not on a free day,
    - per day the sum over `steps` + open `otherSteps` ≤ maxMinutes,
    - minutes between 5 and 60,
    - at most 30 steps.
- `fallbackSteps(input: { goal: Goal; today: string; maxMinutes: number; freeDays: number[]; otherSteps: PlanStep[] }): PlanStep[]`
  - Rule from the old `makeStudyPlan`, extended to the whole time until `goal.targetDate`, at most 30 days:
    - exam: practice 7/5/3 days before (15 min), practiceTest 2 days before (20 min), review 1 day before (10 min);
    - topic goal without a date: 4 practice steps over the next 8 school days.
  - Same placement search as today: wanted day, then earlier, then later before the deadline.
- `homeworkStep(a: Appointment): PlanStep`: the day before, 15 min, kind `homework`, no goalId.
- `daySummary(steps: PlanStep[], from: string, days: number): { date: string; steps: PlanStep[]; minutes: number }[]`, used by the UI.

- [ ] Write tests:
  - `validatePlan` rejects a past date, a free day, a date on or after the deadline, a day over the limit counted together with `otherSteps`, and more than 30 steps.
  - It accepts a valid plan.
  - `fallbackSteps` for an exam in 10 days with free days `[3,6]` gives steps with kinds `practice×3, practiceTest, review` and passes `validatePlan`.
  - An exam in 1 day gives only `review`.
  - A topic goal gives 4 steps.
- [ ] Run, expect FAIL. Implement. Run `npm run typecheck && npm test`, expect PASS.
- [ ] Commit: `move plan rules to shared and validate plans`.

### Task 3: Goals and plan service with appointment sync and manual actions

**Files:**
- Create: `src/main/goals.ts`
- Modify: `src/main/index.ts` (IPC), `src/preload/index.ts`, `src/shared/types.ts` (`IbisApi`), `src/renderer/src/store.tsx` (load `goals`, `plan`)
- Test: `test/goals.test.ts`

**Interfaces – Consumes:** Task 1 storage, Task 2 rules.

**Interfaces – Produces** (all `async`, taking `kidId` first):
- `addGoal(kidId, input: { title; subject; kind; date?; topics?: string[] }, by: "kid" | "ibis"): Promise<{ goal: Goal; steps: PlanStep[] }>`
  - For `kind: "exam"`: writes an appointment (`appointmentId`) when none exists for that subject and date.
  - Always writes `fallbackSteps` as a provisional plan.
  - `by: "kid"` pushes the event `Kid added goal "<title>" (<id>) for <date>`.
- `planGoal(kidId, goalId, steps: Array<Omit<PlanStep, "id" | "goalId" | "status" | "subject">>): Promise<PlanStep[]>`
  - Replaces the goal's open steps from today on and keeps done and skipped steps.
  - Throws `Error(errors.join("; "))` when `validatePlan` fails.
- `updateStep(kidId, stepId, change: { status?: "done" | "skipped" | "open"; date?: string; result?: PlanStep["result"]; medium?: "paper" | "screen" }, by: "kid" | "ibis" | "app"): Promise<PlanStep>`
  - Validates a new date with `validatePlan`.
  - `by: "kid"` pushes an event.
- `syncAppointments(kidId): Promise<number>`
  - Creates an exam goal with fallback steps for each future exam appointment without a goal, and a homework step for each future homework without a step.
  - Idempotent. Returns the number created.
- `goalsOverview(kidId, today): Promise<object>`: active goals, each with progress (done/total) and the open steps of the next 7 days. Used by `get_overview`.
- New appointments entered on the appointments page go through IPC `goals:addAppointment`. It saves the appointment, then calls `addGoal` (exam) or adds a `homeworkStep`.
- IPC channels: `goals:add`, `goals:updateStep`, `goals:addAppointment`, `goals:deleteAppointment` (also drops that goal's open steps).
- `IbisApi` additions: `addGoal`, `updateStep`, `addAppointment`, `deleteAppointment`.
- At app start, `syncAppointments` runs for every kid before the window opens.

- [ ] Write tests:
  - `addGoal` exam → an appointment and steps exist, and an event is pushed for `by: "kid"`.
  - `planGoal` rejects a free day and keeps a done step.
  - `syncAppointments` twice → the second run returns 0.
  - Deleting an appointment drops open steps.
- [ ] Run, expect FAIL. Implement. Run, expect PASS.
- [ ] Commit: `add learning goals with saved plans and sync existing appointments`.

### Task 4: Ibis host – one panel, episodes, events, prewarm

**Files:**
- Move: `src/main/tutor/` → `src/main/ibis/`. `session.ts` → `practice.ts` (class `PracticeEpisode`), and `server.ts` → `server.ts` (class `IbisServer`).
- Create: `src/main/ibis/host.ts`, `src/main/ibis/talk.ts`, `src/main/ibis/talkTools.ts`, `src/main/ibis/practiceTools.ts` (was `tools.ts`)
- Modify: `src/main/index.ts`, `src/preload/index.ts`, `src/shared/types.ts`
- Test: `test/host.test.ts`. Update `test/tutor.test.ts` → `test/practice.test.ts`.

**Interfaces – Produces:**
- `IbisView = { status: "off" | "starting" | "thinking" | "waiting"; owner: "talk" | "practice" | null; messages: { from: "ibis" | "kid" | "app"; text: string; options?: string[] }[]; practice?: TutorView }`. `TutorView` is the one we have today, plus the optional `stepId` and `mode: "learn" | "test"`.
- `class IbisHost`, one per kid, created by `hosts.get(kidId)`.
  - `constructor(kidId: string, deps: { start: (job: ConversationJob) => Conversation; push: (v: IbisView) => void; server: IbisServer })`. `start` is injected so tests can use a fake.
  - Methods:
    - `open(page: string)`: starts a talk episode if none runs. The first message asks Ibis to greet.
    - `kidSays(text: string, page: string)`
    - `appEvent(text: string)`: sends the text to the running talk episode as `[app] …`, or `pushEvent`s it.
    - `startPractice(input: { subjectId?: string; stepId?: string; mode?: "learn" | "test" })`: the panel owner becomes `practice`, and a fresh talk episode is prewarmed in the background.
    - `practiceAct(a: TutorAction)`
    - `endPractice()`: hands the panel to the prewarmed talk episode and sends it `[app] Practice finished: <result>`.
    - `close()`
  - Panel messages are kept in `ibis-chat.json` (the last 60) so the panel keeps its history across restarts.
  - Episode limits:
    - talk closes after 15 min idle or 30 turns;
    - before closing, the app sends `[app] The conversation ends now. Write your note with the note tool.` and waits at most 20 s;
    - the next kid message starts a new talk episode.
  - Without Claude (`onExit` with an error at start), status is `off`, and `kidSays` answers with the app message `Ibis macht gerade Pause. Du kannst trotzdem alles selbst machen.`
- `class TalkEpisode`, with methods the talk tools call:
  - `overview()`: profile, `goalsOverview`, `readJournal(10)`, last 5 sessions, worksheets with status ≠ checked, current page, and `takeEvents`.
  - `say(text, options?)`: options are at most 4 strings of up to 40 characters each.
  - `note(text)`: calls `appendJournal`.
  - `openPage(page, focus?)`: pages are `today | plan | practice | material | subjects`.
- `IbisServer.mcpConfig(episode)`. `registerTools` picks `talkTools` or `practiceTools` by episode kind.
- IPC channels:
  - `ibis:open`, `ibis:say` (`{ text, page }`), `ibis:option` (the chosen option text is sent as a kid message), `ibis:view`, `ibis:practiceStart`, `ibis:practiceAct`
  - push `ibis` (view) and `ibis-page` (page and focus, for `open_page`).
- Remove `claude:ask`, `askIbis`, `tutor:*` and `ChatPanel.tsx`; the panel replaces them.

- [ ] Write tests with a fake conversation:
  - `open` sends the greeting prompt containing `ibis:companion`.
  - `appEvent` while busy is queued and sent after `turnEnded`.
  - `appEvent` with no episode goes to `events.jsonl`.
  - `startPractice` makes the owner `practice` and starts a second, prewarmed talk episode.
  - `endPractice` sends `Practice finished` to the prewarmed one.
  - The idle close sends the note request.
  - A failed start sets status `off`, and `kidSays` adds the pause message.
- [ ] Run, expect FAIL. Implement. Run the whole suite; the updated practice tests still pass.
- [ ] Commit: `add ibis host with talk and practice episodes`.

### Task 5: Talk tools and the companion skill

**Files:**
- Create: `claude-plugin/skills/companion/SKILL.md`
- Modify: `src/main/ibis/talkTools.ts`, `src/main/ibis/talk.ts`
- Test: `test/talk.test.ts` (MCP over HTTP, like `practice.test.ts`)

**Interfaces – Produces** (MCP tool names):
- `get_overview`
- `add_goal {title, subject, kind, date?, topics?}` → `addGoal(by: "ibis")`
- `plan_goal {goalId, steps[]}` → `planGoal`
- `update_step {stepId, status?, date?, medium?}`
- `start_practice {stepId?, subjectId?, mode?}`
- `create_worksheet` and `list_worksheets` (Task 9)
- `add_material_text {text}` (Task 11)
- `open_page {page, focus?}`, `say {text, options?}`, `note {text}`
- plus `list_tasks` and `list_due_words` (shared with practice)

The companion skill must say:
- greet in one sentence and say what is due today;
- when an `[app]` event says a goal was added by the kid, ask with `say` options `["Zusammen planen", "Mach du"]`;
- "Zusammen" means asking about topics, hard parts and free time (one question per turn), then calling `plan_goal`;
- for a `practiceTest` step, ask with options `["Auf Papier", "Am Bildschirm"]`, then `update_step medium` and `create_worksheet {test: true}` or `start_practice {mode: "test"}`;
- after `Practice finished` or a checked worksheet, adapt the plan with `plan_goal`, say so in one sentence, and offer the next step;
- planning techniques: spacing, retrieval, interleaving, practice test before the exam, short sessions;
- write nothing outside the tools, keep `say` to at most 3 sentences, and call `note` when asked.

- [ ] Write tests over HTTP:
  - `add_goal` → `get_overview` lists it.
  - `plan_goal` with a step on a free day → `isError` with the rule text.
  - `say` with 5 options → error.
  - `open_page` with an unknown page → error.
  - `start_practice` changes the host owner (fake conversation).
- [ ] Run, expect FAIL. Implement. Run, expect PASS.
- [ ] Commit: `add talk tools and the companion skill`.

### Task 6: Ibis panel in the renderer

**Files:**
- Create: `src/renderer/src/components/IbisPanel.tsx`, `IbisPanel.styled.tsx`
- Modify: `src/renderer/src/App.tsx` (three columns: sidebar, page, panel; at 1100px and below the panel becomes a drawer with a toggle button), `store.tsx` (an `ibisView` hook), `src/renderer/src/pages/Tutor.tsx` (it only renders the task area from `view.practice`, with no coach column)
- Delete: `src/renderer/src/components/ChatPanel.tsx`

**Interfaces – Consumes:** the Task 4 IPC.

The panel shows:
- messages, with option buttons under the last Ibis message;
- a "typing" indicator while `thinking` or `starting`;
- the input box, which sends `ibis:say` with the current page;
- the drop zone (Task 11).

On the `ibis-page` push, the renderer runs `goTo(page)` and scrolls `focus` into view (`data-focus` attribute). On app open it calls `ibis:open` once (guarded against React StrictMode double effects with a module-level flag).

- [ ] Build, then run the smoke test: `IBIS_HOME=<tmp with a kid> IBIS_SMOKE=<png> npx electron .` Expected: a screenshot shows the panel with the greeting, or the pause message without Claude.
- [ ] Commit: `show ibis in a panel on every page`.

### Task 8: Practice bound to plan steps, test mode, crash recovery

**Files:**
- Modify: `src/main/ibis/practice.ts`, `practiceTools.ts`, `claude-plugin/skills/practice-session/SKILL.md`, `src/renderer/src/pages/Tutor.tsx`, `src/renderer/src/pages/Practice.tsx`
- Test: `test/practice.test.ts`

**Interfaces – Produces:**
- `PracticeEpisode` constructor input `{ kidId, subjectId, stepId?, goalId?, mode: "learn" | "test" }`.
- `finish` calls `updateStep(stepId, { status: "done", result }, "app")` and writes `goalId` and `stepId` into the session.
- Test mode:
  - `MAX_TRIES = 1`;
  - no per-task feedback in the view (state stays `ask` and moves on);
  - `help` is ignored;
  - the view gets `timer: startedAt`;
  - solutions are only shown in the end view, as a list `{question, given, solution, correct}`;
  - the session is saved with mode `practiceTest`.
- State is persisted after every change to `tutor/current.json`.
- `recoverPractice(kidId): Promise<boolean>` at start: when `tutor/current.json` exists, it saves the answered runs as a session, deletes the file and `pushEvent`s `Practice was interrupted after N tasks; offer to continue`.
- Practising alone from a step (`Practice.tsx` with `?step=`) calls `updateStep(done)` on save.

- [ ] Write tests:
  - `finish` marks the step done with `result.right/total`.
  - Test mode gives a wrong answer no retry, the view has no solution until finish, and finish saves mode `practiceTest`.
  - `recoverPractice` saves a session from a `current.json` with 2 answered runs and pushes the event.
- [ ] Run, expect FAIL. Implement. Run, expect PASS.
- [ ] Commit: `bind practice to plan steps, add test mode and recover interrupted sessions`.

### Task 9: Worksheets from the plan

**Files:**
- Create: `src/main/worksheets.ts`. `worksheetHtml` moves from `src/renderer/src/lib/worksheet.ts` to `src/shared/worksheet.ts`.
- Modify: `talkTools.ts`, `src/main/index.ts` (the `print` dependency: the existing hidden-window PDF code becomes `printPdf(html): Promise<Buffer>`)
- Test: `test/worksheets.test.ts`

**Interfaces – Produces:**
- `createWorksheet(kidId, input: { subject; title; stepId?; goalId?; test?: boolean; taskIds: string[]; variants?: VariantInput[] }, print: (html: string) => Promise<Buffer>): Promise<WorksheetRecord>`
  - 4–20 tasks; tasks must be approved tasks of the subject; variants go through `cleanTask`.
  - The 3-letter code comes from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` and is unique in the kid folder.
  - The PDF is written to `worksheets/<id>.pdf`. The sheet header shows the code and a blank name line.
  - Test sheets: title prefix «Probeprüfung», no hints, and `Zeit: ___ Min. (Ziel: <minutes>)`.
- `fallbackWorksheet(kidId, stepId)`: picks tasks with `pickTasks` around the subject level, focusing on the step's `focus` topics. Used without Claude, from a button on the step.
- Tools: `create_worksheet {...same}` returns `{id, code, file}`, and `list_worksheets` returns id, code, title, status and created.
- The PDF opens with `shell.openPath` (index.ts) unless `IBIS_SMOKE` is set.

- [ ] Write tests (fake `print` returns `Buffer.from("pdf")`):
  - An unknown task id is rejected.
  - Fewer than 4 tasks is rejected.
  - Codes are unique over 50 sheets.
  - The HTML contains the code and no nickname.
  - A test sheet has no hint text.
- [ ] Run, expect FAIL. Implement. Run, expect PASS.
- [ ] Commit: `create worksheets from the plan with a sheet code`.

### Task 10: Return a sheet and check the scan

**Files:**
- Create: `claude-plugin/skills/worksheet-check/SKILL.md`
- Modify: `src/main/jobs.ts` (job kind `"worksheet-check"`, resumable through `runJob`), `src/main/worksheets.ts`, IPC `worksheets:return`
- Test: `test/worksheets.test.ts`

**Interfaces – Produces:**
- `returnWorksheet(kidId, worksheetId, file: { name; bytes })`: saves the scan to `worksheets/<id>-scan.<ext>`, sets status `returned`, and creates a check job.
- The check job prompt has the sheet JSON without solutions, plus the scan path. The skill returns `{ code, items: [{ n, read, unsure }] }`.
- `mergeCheck(sheet: WorksheetRecord, answer: unknown): WorksheetItemResult[]`
  - keeps only `n` in `1..tasks.length`;
  - `read` is cut to 120 characters;
  - `correct` is computed by `check.ts` against the stored solutions, and is `null` when `unsure` or empty;
  - a wrong `code` throws `Error("Das Foto passt nicht zu Blatt <code>.")`.
- After the check:
  - the sheet status is `checked`;
  - a session is saved with mode `worksheet` (or `practiceTest` for test sheets) that counts only items with `correct !== null`;
  - the step is marked done with its result;
  - the host gets `appEvent("Worksheet <code> checked: x of y right, z unsure")`.
- `clarifyItem(kidId, worksheetId, n, correct: boolean)`: Ibis calls it as tool `resolve_unsure {worksheetId, n, correct}` after asking the kid. It updates the sheet and adds the item to the saved session.

- [ ] Write tests:
  - `mergeCheck` drops `n = 0` and `n > length`, computes `correct` from the stored solutions (`"0,5"` vs `"0.5"` is correct), and marks `unsure` as null.
  - A wrong code throws.
  - The session counts only items that are not null.
  - A check job that is still running at start resumes (via `resumeJobs`).
- [ ] Run, expect FAIL. Implement. Run, expect PASS.
- [ ] Commit: `check returned worksheets from a scan and count them in the plan`.

### Task 11: Material without subject, text material, corrections, parents' overview

**Files:**
- Modify: `src/main/jobs.ts`, `claude-plugin/skills/material/SKILL.md`, `src/main/index.ts`, `src/renderer/src/pages/Material.tsx`, `src/renderer/src/dialogs/ParentsDialog.tsx`
- Create: `src/main/material.ts`, `src/renderer/src/dialogs/MaterialOverview.tsx`
- Test: `test/material.test.ts`

**Interfaces – Produces:**
- `uploadMaterial(kidId, file)`: no subject any more.
- `addMaterialText(kidId, text: string)`: 10–4000 characters.
- Both create a `MaterialEntry` plus a job of kind `material`. The prompt lists the kid's subjects (id and name) and the active goals.
- The skill's JSON gains `subject` (an id from the list, or `null`), `suggestedSubject` (a name, when null), `topics` and `goalId`.
- `correctMaterial(kidId, materialId, change: { subject?; topics?; goalId? })`: allowed for the kid while waiting, and for parents any time.
- `decide(…)` uses the corrected values. When `subject` is null and `suggestedSubject` is set, approval needs `newSubject: { name, color }`, and the parents create the subject.
- `syncMaterialIndex(kidId)` at start: creates entries for existing inbox jobs that have none (idempotent).
- `materialOverview(kidId)`: tree subject → topic → goal, with entries `{ id, source, created, status, words, tasks, solveRate }`. `solveRate` comes from sessions whose `taskId` belongs to the material's tasks.
- `withdrawMaterial(kidId, materialId)`, parents only: removes its words and tasks and sets status `rejected`.
- Tool `add_material_text {text}`. The job-done event says that it waits for the parents.

- [ ] Write tests:
  - `syncMaterialIndex` twice → no duplicates.
  - `correctMaterial` changes the subject before approval, and approval puts the tasks into that subject with `materialId`.
  - Approval with a null subject and no `newSubject` throws.
  - `withdrawMaterial` removes exactly its tasks.
  - Text shorter than 10 characters is rejected.
- [ ] Run, expect FAIL. Implement. Run, expect PASS.
- [ ] Commit: `detect subject and topic of material, accept text and give parents an overview`.

### Task 12: UI rework with ui-ux-pro-max

**Files:**
- Modify: `App.tsx`, `Sidebar.tsx`, the pages, the `*.styled.tsx` files, `tokens.css`
- Create: `pages/Today.tsx` (replaces `Overview.tsx`), `pages/Plan.tsx` (rewritten: goals, steps, appointments, worksheets)
- Delete: `pages/Appointments.tsx`, `pages/Worksheets.tsx` (merged into the plan)

Navigation: Heute · Lernplan · Üben · Material · Fächer.

**Today page:**
- today's steps, each with a start button (practice → `startPractice`, flashcards, worksheet → «Blatt erstellen» or «Blatt zurückgeben», practiceTest → the medium choice);
- progress per goal;
- streak and stars.

**Plan page:**
- the goals list with a progress bar;
- per goal, a timeline of its steps (status, tick off, move, skip);
- the new goal form (exam with date, or topic);
- worksheets per goal with status and the return button;
- the free days setting.

Use `ui-ux-pro-max` for the visual direction within the existing tokens. Keep it child-friendly, calm and big enough to hit with the mouse.

- [ ] Run the smoke screenshots of Heute, Lernplan, Üben and Material, each with the panel, light and dark. Check them visually.
- [ ] Commit: `rework the ui around goals, plan and the ibis panel`.

### Task 13: Live test, docs

**Files:**
- Modify: `docs/architecture.md`, `AGENTS.md` (paths `src/main/ibis/`, the episode model), `README.md`
- Create: `scripts/live-ibis.ts` (not run by `npm test`)

The live script runs against the real Claude:
1. start a kid with an approved task set;
2. `open` → greeting;
3. add an exam by hand → Ibis asks with options → choose «Mach du» → the plan changes;
4. start practice from a step → answer → finish → the step is done and the plan is adapted;
5. `create_worksheet` → return a scan rendered from the sheet HTML with answers filled in (a PNG made by printing the HTML with the answers to an image) → checked.

The script prints each stage, and a stage fails when its expected file state is missing.

- [ ] Run `node scripts/live-ibis.ts`. Expected: all stages OK.
- [ ] Update the docs. Commit: `document the ibis episodes and add a live test`.
