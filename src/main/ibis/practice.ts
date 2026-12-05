// practice.ts – One practice session that Ibis (Claude) leads (a "practice" episode).
//
// Who does what:
//  • Claude decides what happens: it calls the MCP tools (tools.ts), and each tool calls a method here
//    (showTask, say, finish …). The screen changes at once.
//  • The kid answers on the screen. The engine room checks the answer itself (check.ts) and
//    tells Claude the result as a message. Claude never decides alone whether an answer is right.
//  • This class keeps the state and sends a "view" of it to the user interface after every change.
//    The view never contains the solution of an open task.

import fs from "node:fs/promises";
import path from "node:path";
import * as storage from "../storage.ts";
import { updateStep } from "../goals.ts";
import { pushEvent } from "../learning.ts";
import { recordPractice } from "../practiceResult.ts";
import { makeVariant } from "../clean.ts";
import { checkNumber, checkWord, type CheckResult } from "../../shared/check.ts";
import { wordTask } from "../../shared/content.ts";
import { daysBetween, today } from "../../shared/dates.ts";
import { REST_DAYS, dueWords, starsFor } from "../../shared/progress.ts";
import { Episode } from "./episode.ts";
import { listDueWords, listTasks } from "./library.ts";
import { readTopics, scopeText } from "../topics.ts";
import { canonicalTopic, repeatStart, sameTopic, scopeItems } from "../../shared/topics.ts";
import type { QuestionPart, Session, SessionTask, Subject, Task, TutorAction, TutorStatus, TutorView, PracticeStart } from "../../shared/types.ts";

export const MAX_TRIES = 3;      // after the third wrong try the solution is shown (in a test: one try)
const MAX_TASKS = 40;            // a session never gets longer than this

type Attempt = CheckResult & { answer: string };
type Run = { shownId: string; task: Task; variantOf?: string; attempts: Attempt[]; revealed: boolean };

const isOver = (r: Run, tries = MAX_TRIES) => r.revealed || r.attempts.some((a) => a.ok) || r.attempts.length >= tries;
const rightFirstTry = (r: Run) => r.attempts[0]?.ok === true;
const starsOf = (r: Run) => { const i = r.attempts.findIndex((a) => a.ok); return i < 0 ? 0 : starsFor(i + 1); };
const plain = (q: QuestionPart[]) => q.map((p) => (typeof p === "string" ? p : p.big)).join("");
const short = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export type PracticeHooks = {
  onView: (view: TutorView) => void;           // the task area changed
  onFinished: (summary: string, right: number, total: number) => void; // the session is saved
};

// topicIds: the practice stays inside these topics (only their tasks and words): a topic page, or the scope of a
// plan step (shared/topics.ts, practiceScope). None: the whole subject.
// again: the start as asked (host.startPractice), so «Nochmals versuchen» repeats it exactly.
export type PracticeOptions = { stepId?: string; goalId?: string; topicIds?: string[]; mode?: "learn" | "test"; again?: PracticeStart };
// topicId: what an older version saved (one topic).
type Saved = PracticeOptions & { subjectId: string | null; startedAt: string; finished: Run[]; current: Run | null; topicId?: string };
const currentFile = (kidId: string) => path.join(storage.kidFolder(kidId), "tutor", "current.json");

export class PracticeEpisode extends Episode {
  readonly kind = "practice";
  subjectId: string | null;
  readonly stepId?: string;
  readonly goalId?: string;
  readonly topicIds: string[];
  private readonly again?: PracticeStart;
  readonly mode: "learn" | "test";
  private readonly tries: number;
  private readonly startedAt = new Date().toISOString();
  private saving: Promise<void> = Promise.resolve();
  private current: Run | null = null;
  private finished: Run[] = [];
  private shownCount = 0;
  private summary?: string;
  private hooks: PracticeHooks;
  // What Ibis says during a practice belongs to the task, not to the chat: one message next to the task.
  private coach?: { id: number; text: string };
  private kidQuestion?: string;

  constructor(kidId: string, subjectId: string | null, hooks: PracticeHooks, options: PracticeOptions = {}) {
    super(kidId);
    this.subjectId = subjectId;
    this.hooks = hooks;
    this.stepId = options.stepId;
    this.goalId = options.goalId;
    this.topicIds = options.topicIds ?? [];
    this.again = options.again;
    this.mode = options.mode === "test" ? "test" : "learn";
    this.tries = this.mode === "test" ? 1 : MAX_TRIES;
    // On disk from the start: an open practice keeps its topic (topics.ts, dropIfEmpty), also before the first task.
    if (this.topicIds.length) this.persist();
  }

  // When Claude is gone, the kid can still stop and keep what was done.
  close(): void { this.stop(); }

  // ---------- What the kid does ----------
  async act(action: TutorAction): Promise<void> {
    if (action.type === "answer") return this.answer(short(action.text, 200));
    if (action.type === "help") {
      if (this.mode === "test") return; // no help in a test
      if (this.current && !isOver(this.current, this.tries)) this.tell(`[app] The kid pressed «Hilfe» on task ${this.current.shownId}.`);
      else this.tell("[app] The kid pressed «Hilfe».");
      return;
    }
    if (action.type === "message") {
      const text = short(action.text, 300);
      if (!text) return;
      this.kidQuestion = text;
      this.tell("[kid] " + text);
      this.changed();
      return;
    }
    if (action.type === "stop") {
      if (this.status === "done") return;
      // Without Claude we save what is there ourselves.
      if (!this.isOpen) { await this.finish({ summary: "" }); return; }
      this.tell("[app] The kid wants to stop now. Say goodbye in one sentence and call finish_session.");
    }
  }

  private answer(text: string): void {
    const run = this.current;
    if (!run || isOver(run, this.tries) || !text) return;
    const { task } = run;
    const result: CheckResult = task.kind === "choice" ? { ok: text === task.solutions[0] }
      : task.kind === "number" ? checkNumber(text, task.solutions[0]) : checkWord(text, task.solutions);
    run.attempts.push({ ...result, answer: text });
    const n = run.attempts.length;
    if (this.mode === "test") {
      this.tell(`[app] Answer to task ${run.shownId} recorded (${result.ok ? "right" : "wrong"}; test mode: no feedback to the kid, show the next task or finish).`);
      this.changed();
      return;
    }
    let note: string;
    if (result.ok) note = "right";
    else {
      const parts = [result.tag && `mistake: ${result.tag}`, result.hint && `the app showed: "${result.hint}"`].filter(Boolean).join("; ");
      note = "wrong" + (parts ? ` (${parts})` : "") + (isOver(run, this.tries) ? ". No tries left: the screen shows the solution now." : ". The task stays open for another try.");
    }
    this.tell(`[app] Answer to task ${run.shownId} (try ${n} of ${this.tries}): "${text}" → ${note}`);
    this.changed(); // the kid sees right or wrong at once, before Claude says anything
  }

  // ---------- What Claude can do (called by the MCP tools) ----------
  private async subject(): Promise<Subject> {
    if (!this.subjectId) throw new Error("No subject yet. Call choose_subject first.");
    const subjects = await storage.readKidFile(this.kidId, "subjects.json", []);
    const s = subjects.find((x) => x.id === this.subjectId);
    if (!s) throw new Error("The subject does not exist any more.");
    return s;
  }

  async learner(): Promise<object> {
    const [topics, goals, profile, subjects, appointments, tasks, words, cards, sessions] = await Promise.all([
      readTopics(this.kidId),
      storage.readKidFile(this.kidId, "goals.json", []),
      storage.readKidFile(this.kidId, "profile.json", null as never),
      storage.readKidFile(this.kidId, "subjects.json", []),
      storage.readKidFile(this.kidId, "appointments.json", []),
      storage.readKidFile(this.kidId, "tasks.json", []),
      storage.readKidFile(this.kidId, "words.json", []),
      storage.readKidFile(this.kidId, "flashcards.json", {}),
      storage.recentSessions(this.kidId, 5),
    ]);
    const now = today();
    return {
      today: now,
      kid: { nickname: profile.nickname, age: profile.age, grade: profile.grade, goal: profile.goal, maxMinutes: profile.maxMinutes },
      subjects: subjects.map((s) => {
        // this session's subject counts only its scope, as list_tasks and list_due_words show it
        const mine = <T extends { subject: string; topicId?: string }>(all: T[]) => s.id === this.subjectId ? scopeItems(topics, s.id, this.topicIds, all) : all.filter((x) => x.subject === s.id);
        const own = mine(words);
        return {
          id: s.id, name: s.name, level: s.level, stumblingBlocks: s.stumblingBlocks,
          tasks: mine(tasks).length, words: own.length,
          dueWords: own.filter((w) => { const c = cards[w.id]; return !c || !c.last || daysBetween(c.last, now) >= REST_DAYS[c.box]; }).length,
        };
      }),
      soon: appointments.filter((a) => { const d = daysBetween(now, a.date); return d >= 0 && d <= 28; })
        .sort((a, b) => a.date.localeCompare(b.date)).map((a) => ({ type: a.type, subject: a.subject, title: a.title, date: a.date, inDays: daysBetween(now, a.date) })),
      lastSessions: sessions.map((s) => ({
        date: s.date.slice(0, 10), subject: s.subject, ...(scopeText(topics, goals, s) ? { practised: scopeText(topics, goals, s) } : {}), mode: s.mode, right: s.correct, of: s.total,
        mistakes: [...new Set(s.tasks.filter((t) => !t.correct && t.tag).map((t) => t.tag))].slice(0, 4), summary: s.summary,
      })),
      thisSession: { subject: this.subjectId, ...(this.topicIds.length ? { onlyTopics: await this.topicNames(), note: "tasks, words and dueWords of this subject count only these topics" } : {}), tasksShown: this.shownCount, finished: this.finished.length },
    };
  }

  async chooseSubject(id: string): Promise<string> {
    const subjects = await storage.readKidFile(this.kidId, "subjects.json", []);
    if (!subjects.some((s) => s.id === id)) throw new Error("Unknown subject. Use an id from get_learner.");
    if (this.finished.length || this.current) throw new Error("The subject is fixed once a task was shown.");
    if (this.topicIds.length && id !== this.subjectId) throw new Error("This practice is about certain topics: the subject is fixed.");
    if (id !== this.subjectId) this.listed.clear(); // what was listed belongs to the subject before
    this.subjectId = id;
    this.changed();
    return "Subject set: " + id;
  }

  // What this practice already listed stays allowed, even when its material is moved or its topic
  // merged meanwhile: Claude may show what it has seen in list_tasks and list_due_words.
  private listed = new Set<string>();

  async listTasks(filter: { topic?: string; level?: number; limit?: number }): Promise<object> {
    const result = await listTasks(this.kidId, await this.subject(), filter, this.topicIds) as { tasks: { id: string }[] };
    for (const t of result.tasks) this.listed.add(t.id);
    return result;
  }

  async dueWords(limit = 10): Promise<object> {
    const due = await listDueWords(this.kidId, (await this.subject()).id, limit, this.topicIds) as { id: string }[];
    for (const w of due) this.listed.add(w.id);
    return due;
  }

  private async topicNames(): Promise<string[]> {
    const topics = await readTopics(this.kidId);
    return this.topicIds.map((id) => canonicalTopic(topics, id)?.name).filter((n): n is string => !!n);
  }
  // May this task or word be shown? Listed before, or of the subject and (a merged topic counts as the one it went into) the topic.
  private async allowed(subjectId: string): Promise<(x: { id: string; subject: string; topicId?: string }) => boolean> {
    const topics = this.topicIds.length ? await readTopics(this.kidId) : [];
    // The subject always has to fit; what was listed only skips the topic check.
    return (x) => x.subject === subjectId && (this.listed.has(x.id) || !this.topicIds.length || this.topicIds.some((id) => sameTopic(topics, x.topicId, id)));
  }

  async showTask(ref: { taskId?: string; wordId?: string }): Promise<object> {
    const subject = await this.subject();
    let task: Task | undefined;
    const ok = await this.allowed(subject.id);
    if (ref.taskId) task = (await storage.readKidFile(this.kidId, "tasks.json", [])).find((t) => t.id === ref.taskId && ok(t));
    else if (ref.wordId) {
      const word = (await storage.readKidFile(this.kidId, "words.json", [])).find((w) => w.id === ref.wordId && ok(w));
      if (word) task = wordTask(word);
    }
    if (!task) throw new Error("Not found. Use an id from list_tasks or list_due_words.");
    return this.put(task);
  }

  async showVariant(input: { baseTaskId: string; question: unknown; choices?: string[]; solutions: string[]; hint: string; explain: string; level?: number }): Promise<object> {
    const subject = await this.subject();
    const ok = await this.allowed(subject.id);
    const base = (await storage.readKidFile(this.kidId, "tasks.json", [])).find((t) => t.id === input.baseTaskId && ok(t));
    if (!base) throw new Error("A variant needs an approved task as its base. Use an id from list_tasks.");
    return this.put({ ...makeVariant(base, input), id: base.id + "~v" + (this.shownCount + 1), subject: subject.id }, base.id);
  }

  private put(task: Task, variantOf?: string): object {
    if (this.status === "done") throw new Error("The session is finished.");
    if (this.shownCount >= MAX_TASKS) throw new Error("This session is long enough. Call finish_session.");
    if (this.current?.attempts.length) this.finished.push(this.current); // an answered task that was left open counts as not right
    this.shownCount++;
    this.current = { shownId: "s" + this.shownCount, task, variantOf, attempts: [], revealed: false };
    this.changed();
    return { shownId: this.current.shownId, onScreen: plain(task.question), kind: task.kind, choices: task.choices, solutions: task.solutions, hint: task.hint, explain: task.explain };
  }

  say(text: string): string {
    const t = short(text, 500);
    if (!t) throw new Error("Empty message.");
    this.coach = { id: (this.coach?.id ?? 0) + 1, text: t };
    this.changed();
    return "Shown next to the task (it replaces your last message).";
  }

  showSolution(): string {
    if (!this.current) throw new Error("No task on the screen.");
    this.current.revealed = true;
    this.changed();
    return "The solution is on the screen: " + this.current.task.solutions[0];
  }

  // Saves the session like the normal practice mode does: stars, streak, flashcard boxes, level.
  // A session for a plan step ticks the step off.
  async finish(input: { summary: string; level?: number }): Promise<string> {
    if (this.status === "done") return "Already finished.";
    if (this.current?.attempts.length) this.finished.push(this.current);
    this.current = null;
    const runs = this.finished;
    this.summary = short(input.summary, 600) || undefined;
    const { right, total } = await saveRuns(this.kidId, { subjectId: this.subjectId, stepId: this.stepId, goalId: this.goalId, topicIds: this.topicIds, mode: this.mode }, runs, this.summary, input.level);
    if (this.stepId) await updateStep(this.kidId, this.stepId, { status: "done", result: { right, total } }, "app").catch(() => {});
    this.markDone();
    this.changed();
    this.hooks.onFinished(this.summary || "", right, total);
    return "Saved. The kid sees the end screen. Stop now.";
  }

  // Resolves when the state is on disk (for tests).
  persisted(): Promise<void> { return this.saving; }

  // After every change the state goes to tutor/current.json. If the app crashes, recoverPractice saves it.
  private persist(): void {
    const file = currentFile(this.kidId);
    const done = this.status === "done";
    const state: Saved = { subjectId: this.subjectId, stepId: this.stepId, goalId: this.goalId, ...(this.topicIds.length ? { topicIds: this.topicIds } : {}), mode: this.mode, ...(this.again ? { again: this.again } : {}), startedAt: this.startedAt, finished: this.finished, current: this.current };
    this.saving = this.saving.then(() => (done ? fs.rm(file, { force: true }) : storage.writeJson(file, state))).catch(() => {});
  }

  // ---------- The view for the user interface ----------
  async view(): Promise<TutorView> {
    const subjects = await storage.readKidFile(this.kidId, "subjects.json", []);
    const s = subjects.find((x) => x.id === this.subjectId);
    const runs = [...this.finished, ...(this.current && isOver(this.current, this.tries) ? [this.current] : [])];
    const r = this.current;
    const test = this.mode === "test";
    let task: TutorView["task"];
    if (r) {
      const over = isOver(r, this.tries), last = r.attempts[r.attempts.length - 1];
      task = {
        shownId: r.shownId, topic: r.task.topic, level: r.task.level, kind: r.task.kind, question: r.task.question,
        choices: r.task.choices, graphic: r.task.graphic, attempts: r.attempts.length,
        state: !over ? (r.attempts.length ? "retry" : "ask") : test ? "answered" : last?.ok ? "right" : "shown",
        appHint: last && !last.ok && !test ? last.hint : undefined,
        ...(over && !test ? { solution: r.task.solutions[0], explain: r.task.explain } : {}),
      };
    }
    return {
      id: this.id, status: this.status, subject: s && { id: s.id, name: s.name, color: s.color },
      task, results: test && this.status !== "done" ? runs.map(() => true) : runs.map(rightFirstTry),
      stars: test && this.status !== "done" ? 0 : runs.reduce((n, x) => n + starsOf(x), 0), summary: this.summary, error: this.error,
      mode: this.mode, stepId: this.stepId, ...(this.topicIds.length === 1 ? { topicId: this.topicIds[0] } : {}), again: this.again, startedAt: this.startedAt, coach: this.coach, kidQuestion: this.kidQuestion,
      // after a test: every task with your answer and the solution
      review: test && this.status === "done" ? this.finished.map((x) => ({ question: plain(x.task.question), given: x.attempts.at(-1)?.answer ?? "", solution: x.task.solutions[0], correct: rightFirstTry(x) })) : undefined,
    };
  }

  protected changed(): void {
    this.persist();
    this.view().then(this.hooks.onView, () => {});
  }
}

// Saves answered tasks as a session (stars, streak, flashcards, level). Used by finish and after a crash.
async function saveRuns(kidId: string, info: PracticeOptions & { subjectId: string | null }, runs: Run[], summary?: string, level?: number): Promise<{ right: number; total: number }> {
  const right = runs.filter(rightFirstTry).length;
  if (!runs.length || !info.subjectId) return { right, total: runs.length };
  const tasks: SessionTask[] = runs.map((r) => {
    const correct = rightFirstTry(r);
    return {
      topic: r.task.topic, level: r.task.level, correct, attempts: r.attempts.length,
      tag: correct ? undefined : r.attempts.find((a) => !a.ok && a.tag)?.tag || r.task.topic,
      wordId: r.task.wordId, taskId: r.task.wordId ? undefined : r.variantOf ?? r.task.id,
    };
  });
  const session: Session = {
    subject: info.subjectId, mode: info.mode === "test" ? "practiceTest" : "tutor", date: new Date().toISOString(), total: tasks.length,
    correct: right, stars: runs.reduce((n, r) => n + starsOf(r), 0), tasks, summary,
    ...(info.goalId ? { goalId: info.goalId } : {}), ...(info.stepId ? { stepId: info.stepId } : {}), ...(info.topicIds?.length === 1 ? { topicId: info.topicIds[0] } : {}), // a session counts for one topic only
  };
  await recordPractice(kidId, session, level);
  return { right, total: runs.length };
}

// At start: a practice that was still running when the app stopped (crash, closed) is saved now,
// and Ibis hears about it, so it can offer to go on. Returns true when something was saved.
export async function recoverPractice(kidId: string): Promise<boolean> {
  const file = currentFile(kidId);
  const saved = await storage.readJson<Saved | null>(file, null);
  if (!saved) return false;
  await fs.rm(file, { force: true });
  const runs = [...(saved.finished || []), ...(saved.current?.attempts?.length ? [saved.current] : [])];
  if (!runs.length) return false;
  const topicIds = saved.topicIds ?? (saved.topicId ? [saved.topicId] : []);
  const { right, total } = await saveRuns(kidId, { ...saved, topicIds }, runs, undefined);
  const start = repeatStart({ ...saved, subjectId: saved.subjectId ?? undefined, topicIds }); // the same scope as before
  await pushEvent(kidId, `Practice was interrupted after ${total} tasks (${right} right on the first try). It was saved. Offer to continue with a new practice in the same scope: start_practice with ${JSON.stringify(start)}.`);
  return true;
}
