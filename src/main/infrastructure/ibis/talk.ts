// talk.ts – A "talk" episode: Ibis greets, plans with the kid and answers questions.
//
// Each talk episode starts from a short overview (get_overview): goals and plan, the journal
// (Ibis' notes from earlier conversations), the last sessions and what happened in between.
// Before it ends, Ibis writes a note into the journal. So the next episode knows what happened.
// Every message is also written down at once (transcript.ts), in case the talk ends without a note.

import * as storage from "../persistence/storage.ts";
import { mediatorFor } from "../system/mediator.ts";
import { GetPlanQuery } from "../../application/goals/queries/GetPlan.ts";
import { readTopics, scopeText } from "../content/topics.ts";
import { goalLevels, liveScope, liveTopics, practiceScope, sheetTopic } from "../../../shared/views/topics.ts";
import { appendJournal, readJournal } from "./FileJournal.ts";
import { listWorksheets } from "../worksheets/JsonWorksheetRepository.ts";
import { takeEvents } from "../events/eventFile.ts";
import { forget } from "./transcript.ts";
import { Episode } from "./episode.ts";
import { createWorksheet, worksheetPdf, type NewWorksheet } from "../worksheets/worksheets.ts";
import { IBIS_PAGES, type IbisPage, type PracticeStart } from "../../../shared/contracts/inputs.ts";
import { type IbisForm } from "../../../shared/views/ibis.ts";
import { addDays, toDate, today } from "../../../shared/contracts/dates.ts";

const short = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export type TalkHooks = {
  onChange: () => void;                                         // status changed (thinking, waiting …)
  onSay: (text: string, options?: string[], form?: IbisForm) => boolean; // false: this episode may not talk now
  onOpenPage: (page: IbisPage, focus?: string) => boolean;        // false: the kid is practising, do not move it away
  page: () => string;                                           // the page the kid has open
  startPractice: (input: PracticeStart) => Promise<string>;
  print: (html: string) => Promise<Buffer>;
  openFile: (file: string) => void;
  news: () => void;
};

export class TalkEpisode extends Episode {
  readonly kind = "talk";
  private hooks: TalkHooks;
  noted = false; // wrote its journal note
  notedUntil = 0; // the note covers the kid's and app's lines up to this transcript number
  lastKid = 0;    // transcript number of the kid's last message in this talk

  constructor(kidId: string, hooks: TalkHooks) {
    super(kidId);
    this.hooks = hooks;
  }

  protected changed(): void { this.hooks.onChange(); }

  // ---------- Called by the talk tools (talkTools.ts) ----------
  async overview(): Promise<object> {
    const [profile, subjects, sessions, journal, events, sheets, topics, goals, tasks] = await Promise.all([
      storage.readKidFile(this.kidId, "profile.json", null as never),
      storage.readKidFile(this.kidId, "subjects.json", []),
      storage.recentSessions(this.kidId, 5),
      readJournal(this.kidId, 10),
      takeEvents(this.kidId),
      listWorksheets(this.kidId),
      readTopics(this.kidId),
      storage.readKidFile(this.kidId, "goals.json", []),
      storage.readKidFile(this.kidId, "tasks.json", []),
    ]);
    return {
      page: this.hooks.page(),
      kid: { nickname: profile?.nickname, age: profile?.age, grade: profile?.grade, maxMinutes: profile?.maxMinutes, freeDays: profile?.freeDays },
      subjects: subjects.map((s) => ({ id: s.id, name: s.name, level: s.level, stumblingBlocks: s.stumblingBlocks,
        topics: liveTopics(topics).filter((t) => t.subject === s.id).map((t) => ({ id: t.id, name: t.name, status: t.status })) })),
      ...(await mediatorFor("ibis").send(GetPlanQuery, { kidId: this.kidId })),
      openWorksheets: sheets.filter((w) => w.status !== "checked").map((w) => ({ id: w.id, code: w.code, title: w.title, status: w.status, stepId: w.stepId, goalId: w.goalId, topicId: sheetTopic(topics, w, tasks)?.id })), // as list_worksheets
      lastSessions: sessions.map((s) => ({ date: s.date.slice(0, 10), subject: s.subject, ...(scopeText(topics, goals, s) ? { practised: scopeText(topics, goals, s) } : {}), mode: s.mode, right: s.correct, of: s.total, summary: s.summary })),
      journal: journal.map((j) => `${j.at.slice(0, 10)} ${j.kind}: ${j.text}`),
      newEvents: events.map((e) => e.text),
    };
  }

  say(text: string, options?: string[]): string {
    const t = short(text, 500);
    if (!t) throw new Error("Empty message.");
    const opts = (options || []).map((o) => short(o, 40)).filter(Boolean);
    if (opts.length > 4) throw new Error("At most 4 options.");
    if (!this.hooks.onSay(t, opts.length ? opts : undefined)) throw new Error("The kid is practising right now. Wait until the practice is finished.");
    return "Shown.";
  }

  // Planning together, step 1: a form with the days until the exam; the kid says how much time it has.
  async askDays(input: { text: string; goalId?: string; to?: string }): Promise<string> {
    const [profile, goals, days] = await Promise.all([
      storage.readKidFile(this.kidId, "profile.json", null as never), storage.readKidFile(this.kidId, "goals.json", []), storage.readKidFile(this.kidId, "days.json", {}),
    ]);
    const goal = input.goalId ? goals.find((g) => g.id === input.goalId && g.status === "active") : undefined;
    if (input.goalId && !goal) throw new Error("Unknown or finished goal: " + input.goalId);
    const last = input.to && /^\d{4}-\d{2}-\d{2}$/.test(input.to) ? input.to : goal?.targetDate ? addDays(goal.targetDate, -1) : addDays(today(), 6);
    const list: Extract<IbisForm, { kind: "days" }>["days"] = [];
    for (let d = today(); d <= last && list.length < 14; d = addDays(d, 1))
      list.push({ date: d, minutes: days[d] ?? null, free: (profile?.freeDays || []).includes(toDate(d).getDay()) });
    if (!list.length) throw new Error("There are no days left before that date.");
    const form: IbisForm = { kind: "days", goalId: goal?.id, max: profile?.maxMinutes || 30, days: list };
    if (!this.hooks.onSay(short(input.text, 500) || "Wann hast du Zeit?", undefined, form)) throw new Error("The kid is practising right now.");
    return "The form is shown. Wait for the kid's answer (it comes as a [kid] (form) message).";
  }

  // Planning together, step 2: the topics of the goal; the kid says what it knows already.
  async askTopics(input: { text: string; goalId: string }): Promise<string> {
    const goal = (await storage.readKidFile(this.kidId, "goals.json", [])).find((g) => g.id === input.goalId && g.status === "active");
    if (!goal) throw new Error("Unknown or finished goal: " + input.goalId);
    // The goal's topics (topics.json); an older goal without them, its free lines.
    const topics = await readTopics(this.kidId);
    const items = goal.topicIds?.length
      ? practiceScope(topics, undefined, goal).map((id) => ({ topic: id, label: topics.find((t) => t.id === id)!.name }))
      : goal.topics.map((t) => ({ topic: t }));
    if (!items.length) throw new Error("This goal has no topics yet. Ask the kid which topics come in the exam and save them with update_goal (topicIds from get_overview) first.");
    const form: IbisForm = { kind: "topics", goalId: goal.id, topics: items.map((t) => ({ ...t, level: goalLevels(topics, goal)[t.topic] })) };
    if (!this.hooks.onSay(short(input.text, 500) || "Was kannst du schon?", undefined, form)) throw new Error("The kid is practising right now.");
    return "The form is shown. Wait for the kid's answer (it comes as a [kid] (form) message).";
  }

  // Something the kid wrote is not in a note yet: the talk should end with one.
  get needsNote(): boolean { return !this.noted || this.lastKid > this.notedUntil; }

  async note(text: string): Promise<string> {
    const t = short(text, 500);
    if (!t) throw new Error("Empty note.");
    await appendJournal(this.kidId, { kind: "talk", text: t });
    this.noted = true;
    // The note covers what Claude had seen when this turn started; a message typed since then stays.
    this.notedUntil = this.turnSentNumber;
    await forget(this.kidId, this.id, this.turnSentNumber).catch(() => {});
    return "Saved in the journal.";
  }

  openPage(page: string, focus?: string): string {
    if (!(IBIS_PAGES as readonly string[]).includes(page)) throw new Error("Unknown page. One of: " + IBIS_PAGES.join(", "));
    if (!this.hooks.onOpenPage(page as IbisPage, focus ? short(focus, 60) : undefined)) throw new Error("The kid is practising right now. Do not open pages until the practice is finished.");
    return "Opened " + page + ".";
  }

  startPractice(input: PracticeStart): Promise<string> {
    return this.hooks.startPractice(input);
  }

  // A worksheet for a plan step, or a free one for a goal or subject. The PDF opens, so the kid can print it.
  async createWorksheet(input: Omit<NewWorksheet, "subject" | "title"> & { subject?: string; title?: string }): Promise<object> {
    const step = input.stepId ? (await storage.readKidFile(this.kidId, "plan.json", [])).find((s) => s.id === input.stepId) : undefined;
    if (input.stepId && !step) throw new Error("Unknown step: " + input.stepId);
    const subject = step?.subject ?? input.subject;
    if (!subject) throw new Error("Give a stepId or a subject.");
    const sheet = await createWorksheet(this.kidId, {
      ...input, subject, title: input.title || step?.title || "Arbeitsblatt", goalId: step?.goalId ?? input.goalId, focus: input.focus ?? step?.focus, minutes: input.minutes ?? step?.minutes,
      test: input.test ?? step?.kind === "practiceTest",
    }, this.hooks.print);
    this.hooks.openFile(worksheetPdf(this.kidId, sheet.id));
    this.hooks.news();
    return { id: sheet.id, code: sheet.code, tasks: sheet.tasks.length, test: sheet.test, opened: true };
  }

  async worksheets(): Promise<object> {
    const topics = await readTopics(this.kidId), tasks = await storage.readKidFile(this.kidId, "tasks.json", []);
    return (await listWorksheets(this.kidId)).slice(0, 20).map((w) => ({ id: w.id, code: w.code, title: w.title, status: w.status, created: w.created.slice(0, 10), stepId: w.stepId, goalId: w.goalId, topicId: sheetTopic(topics, w, tasks)?.id, focus: w.focus, test: w.test }));
  }
}
