// talk.ts – A "talk" episode: Ibis greets, plans with the kid and answers questions.
//
// Each talk episode starts from a short overview (get_overview): goals and plan, the journal
// (Ibis' notes from earlier conversations), the last sessions and what happened in between.
// Before it ends, Ibis writes a note into the journal. So the next episode knows what happened.

import * as storage from "../storage.ts";
import { goalsOverview } from "../goals.ts";
import { appendJournal, listWorksheets, readJournal, takeEvents } from "../learning.ts";
import { Episode } from "./episode.ts";
import { createWorksheet, worksheetPdf, type NewWorksheet } from "../worksheets.ts";
import { IBIS_PAGES, type IbisPage } from "../../shared/types.ts";

const short = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export type TalkHooks = {
  onChange: () => void;                                         // status changed (thinking, waiting …)
  onSay: (text: string, options?: string[]) => boolean;         // false: this episode may not talk now
  onOpenPage: (page: IbisPage, focus?: string) => void;
  page: () => string;                                           // the page the kid has open
  startPractice: (input: { subjectId?: string; stepId?: string; mode?: "learn" | "test" }) => Promise<string>;
  print: (html: string) => Promise<Buffer>;
  openFile: (file: string) => void;
  news: () => void;
};

export class TalkEpisode extends Episode {
  readonly kind = "talk";
  private hooks: TalkHooks;
  noted = false; // wrote its journal note

  constructor(kidId: string, hooks: TalkHooks) {
    super(kidId);
    this.hooks = hooks;
  }

  protected changed(): void { this.hooks.onChange(); }

  // ---------- Called by the talk tools (talkTools.ts) ----------
  async overview(): Promise<object> {
    const [profile, subjects, sessions, journal, events, sheets] = await Promise.all([
      storage.readKidFile(this.kidId, "profile.json", null as never),
      storage.readKidFile(this.kidId, "subjects.json", []),
      storage.recentSessions(this.kidId, 5),
      readJournal(this.kidId, 10),
      takeEvents(this.kidId),
      listWorksheets(this.kidId),
    ]);
    return {
      today: new Date().toISOString().slice(0, 10),
      page: this.hooks.page(),
      kid: { nickname: profile?.nickname, age: profile?.age, grade: profile?.grade, maxMinutes: profile?.maxMinutes, freeDays: profile?.freeDays },
      subjects: subjects.map((s) => ({ id: s.id, name: s.name, level: s.level, stumblingBlocks: s.stumblingBlocks })),
      ...(await goalsOverview(this.kidId)),
      openWorksheets: sheets.filter((w) => w.status !== "checked").map((w) => ({ id: w.id, code: w.code, title: w.title, status: w.status, stepId: w.stepId })),
      lastSessions: sessions.map((s) => ({ date: s.date.slice(0, 10), subject: s.subject, mode: s.mode, right: s.correct, of: s.total, summary: s.summary })),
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

  async note(text: string): Promise<string> {
    const t = short(text, 500);
    if (!t) throw new Error("Empty note.");
    await appendJournal(this.kidId, { kind: "talk", text: t });
    this.noted = true;
    return "Saved in the journal.";
  }

  openPage(page: string, focus?: string): string {
    if (!(IBIS_PAGES as readonly string[]).includes(page)) throw new Error("Unknown page. One of: " + IBIS_PAGES.join(", "));
    this.hooks.onOpenPage(page as IbisPage, focus ? short(focus, 60) : undefined);
    return "Opened " + page + ".";
  }

  startPractice(input: { subjectId?: string; stepId?: string; mode?: "learn" | "test" }): Promise<string> {
    return this.hooks.startPractice(input);
  }

  // A worksheet for a plan step (or a subject). The PDF opens, so the kid can print it.
  async createWorksheet(input: Omit<NewWorksheet, "subject" | "title"> & { subject?: string; title?: string }): Promise<object> {
    const step = input.stepId ? (await storage.readKidFile(this.kidId, "plan.json", [])).find((s) => s.id === input.stepId) : undefined;
    if (input.stepId && !step) throw new Error("Unknown step: " + input.stepId);
    const subject = step?.subject ?? input.subject;
    if (!subject) throw new Error("Give a stepId or a subject.");
    const sheet = await createWorksheet(this.kidId, {
      ...input, subject, title: input.title || step?.title || "Arbeitsblatt", goalId: step?.goalId, minutes: input.minutes ?? step?.minutes,
      test: input.test ?? step?.kind === "practiceTest",
    }, this.hooks.print);
    this.hooks.openFile(worksheetPdf(this.kidId, sheet.id));
    this.hooks.news();
    return { id: sheet.id, code: sheet.code, tasks: sheet.tasks.length, test: sheet.test, opened: true };
  }

  newsHook(): () => void { return () => this.hooks.news(); }

  async worksheets(): Promise<object> {
    return (await listWorksheets(this.kidId)).slice(0, 20).map((w) => ({ id: w.id, code: w.code, title: w.title, status: w.status, created: w.created.slice(0, 10), stepId: w.stepId, test: w.test }));
  }
}
