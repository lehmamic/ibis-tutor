// session.ts – One practice session that Ibis (Claude) leads.
//
// Who does what:
//  • Claude decides what happens: it calls the MCP tools (tools.ts), and each tool calls a method here
//    (showTask, say, finish …). The screen changes at once.
//  • The kid answers on the screen. The engine room checks the answer itself (check.ts) and
//    tells Claude the result as a message. Claude never decides alone whether an answer is right.
//  • This class keeps the state and sends a "view" of it to the user interface after every change.
//    The view never contains the solution of an open task.

import { randomBytes, randomUUID } from "node:crypto";
import * as storage from "../storage.ts";
import { cleanTask } from "../clean.ts";
import { checkNumber, checkWord, type CheckResult } from "../../shared/check.ts";
import { wordTask } from "../../shared/content.ts";
import { daysBetween, today } from "../../shared/dates.ts";
import { REST_DAYS, dueWords, starsFor, updateCard } from "../../shared/progress.ts";
import type { Conversation } from "../claude.ts";
import type { QuestionPart, Session, SessionTask, Subject, Task, TutorAction, TutorStatus, TutorView } from "../../shared/types.ts";

export const MAX_TRIES = 3;      // after the third wrong try the solution is shown
const MAX_TASKS = 40;            // a session never gets longer than this
const TURN_LIMIT_MS = 120_000;   // Claude must answer within 2 minutes

type Attempt = CheckResult & { answer: string };
type Run = { shownId: string; task: Task; variantOf?: string; attempts: Attempt[]; revealed: boolean };

const isOver = (r: Run) => r.revealed || r.attempts.some((a) => a.ok) || r.attempts.length >= MAX_TRIES;
const rightFirstTry = (r: Run) => r.attempts[0]?.ok === true;
const starsOf = (r: Run) => { const i = r.attempts.findIndex((a) => a.ok); return i < 0 ? 0 : starsFor(i + 1); };
const plain = (q: QuestionPart[]) => q.map((p) => (typeof p === "string" ? p : p.big)).join("");
const short = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export class TutorSession {
  readonly id = randomUUID();
  readonly token = randomBytes(24).toString("hex"); // the MCP server only answers with this token
  status: TutorStatus = "starting";
  subjectId: string | null;
  private messages: TutorView["messages"] = [];
  private current: Run | null = null;
  private finished: Run[] = [];
  private shownCount = 0;
  private summary?: string;
  private error?: string;
  private conversation: Conversation | null = null;
  private busy = false;
  private queue: string[] = [];
  private turnTimer: ReturnType<typeof setTimeout> | null = null;

  readonly kidId: string;
  private onChange: (view: TutorView) => void;

  constructor(kidId: string, subjectId: string | null, onChange: (view: TutorView) => void) {
    this.kidId = kidId;
    this.subjectId = subjectId;
    this.onChange = onChange;
  }

  // ---------- Talking to Claude ----------
  connect(conversation: Conversation): void { this.conversation = conversation; }

  // Send a message to Claude. If Claude is still busy, it waits and goes with the next one.
  tell(text: string): void {
    if (!this.conversation || this.status === "done" || this.status === "failed") return;
    this.queue.push(text);
    if (!this.busy) this.sendQueue();
    this.changed();
  }

  private sendQueue(): void {
    if (!this.queue.length || !this.conversation) return;
    const text = this.queue.join("\n");
    this.queue = [];
    this.busy = true;
    if (this.status !== "starting") this.status = "thinking";
    this.conversation.send(text);
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = setTimeout(() => this.fail("Ibis antwortet gerade nicht."), TURN_LIMIT_MS);
  }

  // Claude finished one message.
  turnEnded(ok: boolean, error?: string): void {
    this.busy = false;
    if (this.turnTimer) clearTimeout(this.turnTimer);
    if (!ok) return this.fail(error || "Ibis hatte ein Problem.");
    if (this.status === "done" || this.status === "failed") return;
    this.status = "waiting";
    if (this.queue.length) this.sendQueue();
    this.changed();
  }

  // Claude stopped (or never started).
  exited(error?: string): void {
    if (this.status !== "done") this.fail(error || "Ibis hat die Übung verlassen.");
  }

  private fail(error: string): void {
    if (this.status === "done") return;
    this.status = "failed";
    this.error = error;
    this.busy = false;
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.conversation?.stop();
    this.changed();
  }

  close(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.conversation?.stop();
    if (this.status !== "done") this.status = "failed";
  }

  // ---------- What the kid does ----------
  async act(action: TutorAction): Promise<void> {
    if (action.type === "answer") return this.answer(short(action.text, 200));
    if (action.type === "help") {
      if (this.current && !isOver(this.current)) this.tell(`[app] The kid pressed «Hilfe» on task ${this.current.shownId}.`);
      else this.tell("[app] The kid pressed «Hilfe».");
      return;
    }
    if (action.type === "message") {
      const text = short(action.text, 300);
      if (!text) return;
      this.messages.push({ from: "kid", text });
      this.tell("[kid] " + text);
      return;
    }
    if (action.type === "stop") {
      if (this.status === "done") return;
      // Without Claude we save what is there ourselves.
      if (!this.conversation || this.status === "failed") { await this.finish({ summary: "" }); return; }
      this.tell("[app] The kid wants to stop now. Say goodbye in one sentence and call finish_session.");
    }
  }

  private answer(text: string): void {
    const run = this.current;
    if (!run || isOver(run) || !text) return;
    const { task } = run;
    const result: CheckResult = task.kind === "choice" ? { ok: text === task.solutions[0] }
      : task.kind === "number" ? checkNumber(text, task.solutions[0]) : checkWord(text, task.solutions);
    run.attempts.push({ ...result, answer: text });
    const n = run.attempts.length;
    let note: string;
    if (result.ok) note = "right";
    else {
      const parts = [result.tag && `mistake: ${result.tag}`, result.hint && `the app showed: "${result.hint}"`].filter(Boolean).join("; ");
      note = "wrong" + (parts ? ` (${parts})` : "") + (isOver(run) ? ". No tries left: the screen shows the solution now." : ". The task stays open for another try.");
    }
    this.tell(`[app] Answer to task ${run.shownId} (try ${n} of ${MAX_TRIES}): "${text}" → ${note}`);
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
    const [profile, subjects, appointments, tasks, words, cards, sessions] = await Promise.all([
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
        const own = words.filter((w) => w.subject === s.id);
        return {
          id: s.id, name: s.name, level: s.level, stumblingBlocks: s.stumblingBlocks,
          tasks: tasks.filter((t) => t.subject === s.id).length, words: own.length,
          dueWords: own.filter((w) => { const c = cards[w.id]; return !c || !c.last || daysBetween(c.last, now) >= REST_DAYS[c.box]; }).length,
        };
      }),
      soon: appointments.filter((a) => { const d = daysBetween(now, a.date); return d >= 0 && d <= 28; })
        .sort((a, b) => a.date.localeCompare(b.date)).map((a) => ({ type: a.type, subject: a.subject, title: a.title, date: a.date, inDays: daysBetween(now, a.date) })),
      lastSessions: sessions.map((s) => ({
        date: s.date.slice(0, 10), subject: s.subject, mode: s.mode, right: s.correct, of: s.total,
        mistakes: [...new Set(s.tasks.filter((t) => !t.correct && t.tag).map((t) => t.tag))].slice(0, 4), summary: s.summary,
      })),
      thisSession: { subject: this.subjectId, tasksShown: this.shownCount, finished: this.finished.length },
    };
  }

  async chooseSubject(id: string): Promise<string> {
    const subjects = await storage.readKidFile(this.kidId, "subjects.json", []);
    if (!subjects.some((s) => s.id === id)) throw new Error("Unknown subject. Use an id from get_learner.");
    if (this.finished.length || this.current) throw new Error("The subject is fixed once a task was shown.");
    this.subjectId = id;
    this.changed();
    return "Subject set: " + id;
  }

  async listTasks(filter: { topic?: string; level?: number; limit?: number }): Promise<object> {
    const subject = await this.subject();
    const [tasks, sessions] = await Promise.all([storage.readKidFile(this.kidId, "tasks.json", []), storage.recentSessions(this.kidId, 30)]);
    const record: Record<string, { right: number; wrong: number }> = {};
    for (const s of sessions) for (const t of s.tasks) if (t.taskId) {
      const r = (record[t.taskId] ??= { right: 0, wrong: 0 });
      if (t.correct) r.right++; else r.wrong++;
    }
    const own = tasks.filter((t) => t.subject === subject.id);
    const list = own.filter((t) => (!filter.topic || t.topic === filter.topic) && (!filter.level || t.level === filter.level));
    return {
      subjectLevel: subject.level,
      topics: [...new Set(own.map((t) => t.topic))],
      tasks: list.slice(0, Math.min(60, filter.limit || 30)).map((t) => ({
        id: t.id, topic: t.topic, level: t.level, kind: t.kind, question: plain(t.question), hasPicture: !!t.graphic, ...record[t.id],
      })),
      total: list.length,
    };
  }

  async dueWords(limit = 10): Promise<object> {
    const subject = await this.subject();
    const [words, cards] = await Promise.all([storage.readKidFile(this.kidId, "words.json", []), storage.readKidFile(this.kidId, "flashcards.json", {})]);
    const due = dueWords(words.filter((w) => w.subject === subject.id), cards, today(), Math.min(30, limit), daysBetween);
    return due.map((w) => ({ id: w.id, german: w.question, box: cards[w.id]?.box ?? null, last: cards[w.id]?.last ?? null }));
  }

  async showTask(ref: { taskId?: string; wordId?: string }): Promise<object> {
    const subject = await this.subject();
    let task: Task | undefined;
    if (ref.taskId) task = (await storage.readKidFile(this.kidId, "tasks.json", [])).find((t) => t.id === ref.taskId && t.subject === subject.id);
    else if (ref.wordId) {
      const word = (await storage.readKidFile(this.kidId, "words.json", [])).find((w) => w.id === ref.wordId && w.subject === subject.id);
      if (word) task = wordTask(word);
    }
    if (!task) throw new Error("Not found. Use an id from list_tasks or list_due_words.");
    return this.put(task);
  }

  async showVariant(input: { baseTaskId: string; question: unknown; choices?: string[]; solutions: string[]; hint: string; explain: string; level?: number }): Promise<object> {
    const subject = await this.subject();
    const base = (await storage.readKidFile(this.kidId, "tasks.json", [])).find((t) => t.id === input.baseTaskId && t.subject === subject.id);
    if (!base) throw new Error("A variant needs an approved task as its base. Use an id from list_tasks.");
    const level = Math.min(5, Math.max(1, Math.round(input.level ?? base.level)));
    if (Math.abs(level - base.level) > 1) throw new Error("A variant may be at most one level easier or harder than its base.");
    const clean = cleanTask({ ...input, kind: base.kind, topic: base.topic, level, graphic: undefined });
    if (!clean) throw new Error(base.kind === "choice" ? "Invalid variant: the right answer (solutions[0]) must be one of the choices." : "Invalid variant: it needs a question and at least one solution.");
    return this.put({ ...clean, id: base.id + "~v" + (this.shownCount + 1), subject: subject.id }, base.id);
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
    this.messages.push({ from: "ibis", text: t });
    if (this.messages.length > 60) this.messages.splice(0, this.messages.length - 60);
    this.changed();
    return "Shown.";
  }

  showSolution(): string {
    if (!this.current) throw new Error("No task on the screen.");
    this.current.revealed = true;
    this.changed();
    return "The solution is on the screen: " + this.current.task.solutions[0];
  }

  // Saves the session like the normal practice mode does: stars, streak, flashcard boxes, level.
  async finish(input: { summary: string; level?: number }): Promise<string> {
    if (this.status === "done") return "Already finished.";
    if (this.current?.attempts.length) this.finished.push(this.current);
    this.current = null;
    const runs = this.finished;
    if (runs.length && this.subjectId) {
      const tasks: SessionTask[] = runs.map((r) => {
        const correct = rightFirstTry(r);
        return {
          topic: r.task.topic, level: r.task.level, correct, attempts: r.attempts.length,
          tag: correct ? undefined : r.attempts.find((a) => !a.ok && a.tag)?.tag || r.task.topic,
          wordId: r.task.wordId, taskId: r.task.wordId ? undefined : r.variantOf ?? r.task.id,
        };
      });
      const session: Session = {
        subject: this.subjectId, mode: "tutor", date: new Date().toISOString(), total: tasks.length,
        correct: tasks.filter((t) => t.correct).length, stars: runs.reduce((n, r) => n + starsOf(r), 0), tasks, summary: short(input.summary, 600) || undefined,
      };
      await storage.recordSession(this.kidId, session);
      let cards = await storage.readKidFile(this.kidId, "flashcards.json", {});
      for (const t of tasks) if (t.wordId) cards = updateCard(cards, t.wordId, t.correct, today());
      await storage.writeKidFile(this.kidId, "flashcards.json", cards);
      if (input.level !== undefined) {
        const subjects = await storage.readKidFile(this.kidId, "subjects.json", []);
        const s = subjects.find((x) => x.id === this.subjectId);
        if (s) {
          s.level = Math.min(5, Math.max(1, s.level - 1, Math.min(s.level + 1, Math.round(input.level))));
          await storage.writeKidFile(this.kidId, "subjects.json", subjects);
        }
      }
    }
    this.summary = short(input.summary, 600) || undefined;
    this.status = "done";
    if (this.turnTimer) clearTimeout(this.turnTimer);
    setTimeout(() => this.conversation?.stop(), 500); // let Claude finish its last tool call
    this.changed();
    return "Saved. The kid sees the end screen. Stop now.";
  }

  // ---------- The view for the user interface ----------
  async view(): Promise<TutorView> {
    const subjects = await storage.readKidFile(this.kidId, "subjects.json", []);
    const s = subjects.find((x) => x.id === this.subjectId);
    const runs = [...this.finished, ...(this.current && isOver(this.current) ? [this.current] : [])];
    const r = this.current;
    let task: TutorView["task"];
    if (r) {
      const over = isOver(r), last = r.attempts[r.attempts.length - 1];
      task = {
        shownId: r.shownId, topic: r.task.topic, level: r.task.level, kind: r.task.kind, question: r.task.question,
        choices: r.task.choices, graphic: r.task.graphic, attempts: r.attempts.length,
        state: !over ? (r.attempts.length ? "retry" : "ask") : last?.ok ? "right" : "shown",
        appHint: last && !last.ok ? last.hint : undefined,
        ...(over ? { solution: r.task.solutions[0], explain: r.task.explain } : {}),
      };
    }
    return {
      id: this.id, status: this.status, subject: s && { id: s.id, name: s.name, color: s.color },
      messages: this.messages.slice(-30), task, results: runs.map(rightFirstTry),
      stars: runs.reduce((n, x) => n + starsOf(x), 0), summary: this.summary, error: this.error,
    };
  }

  private changed(): void {
    this.view().then(this.onChange, () => {});
  }
}
