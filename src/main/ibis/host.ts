// host.ts – Ibis next to the kid: the panel on every page, and the conversations behind it.
//
//   kid types / clicks ──▶ IbisHost ──▶ the episode that owns the panel ──▶ Claude Code
//   Claude's tools ──▶ episode ──▶ IbisHost ──▶ panel (view)
//
// One episode owns the panel at a time:
//  • talk: greeting, planning, questions. Ends after 15 minutes without activity or 30 turns,
//    after writing a note into the journal. The next message starts a fresh one.
// The panel only shows the messages since the app started: every start begins with an empty panel and
// the greeting. What Ibis must remember lives in files (journal, plan, events), not in the chat.
//  • practice: a practice session. While it runs, a new talk episode is started in the background
//    ("prewarmed"), so Ibis is ready at once when the practice is over.
// Things the kid does by hand (adds an exam …) reach Ibis as [app] events (see appEvent).

import { kidFolder, readKidFile } from "../storage.ts";
import type { Conversation, ConversationJob } from "../claude.ts";
import { TalkEpisode } from "./talk.ts";
import { PracticeEpisode } from "./practice.ts";
import { CLOSING_TEXT, PAUSE_TEXT, PRACTICE_INSTRUCTIONS, TALK_INSTRUCTIONS, freshPrompt, greetPrompt, notePrompt, warmPrompt } from "./prompts.ts";
import { setDayTimes, setTopicLevels } from "../goals.ts";
import { pushEvent } from "../learning.ts";
import { WEEKDAYS, toDate } from "../../shared/dates.ts";
import type { DayTimes, IbisFormAnswer, IbisMessage, IbisPage, IbisView, TutorAction, TutorView } from "../../shared/types.ts";

export const TALK_IDLE_MS = 15 * 60_000;
export const TALK_MAX_TURNS = 30;
const NOTE_WAIT_MS = 40_000; // a talk that ends: at most this long for the turn that runs and the note
export const QUIT_NOTE_MS = 12_000; // the app quits: at most this long for the last note
const RETRY_AFTER_MS = 2 * 60_000; // when Claude was not there, try again after this time
const KEEP_MESSAGES = 60; // in memory only, for this app start

type Episode = TalkEpisode | PracticeEpisode;
export type ServerLike = { add(e: Episode): void; remove(e: Episode): void; mcpConfig(e: Episode): object };
export type HostDeps = {
  start: (job: ConversationJob) => Conversation;  // starts Claude (a fake one in tests)
  push: (view: IbisView) => void;                 // send the panel view to the screen
  openPage: (page: IbisPage, focus?: string) => void;
  server: ServerLike;
  model?: string;
  print?: (html: string) => Promise<Buffer>;
  openFile?: (file: string) => void;
  news?: () => void;                              // plan or worksheets changed: reload the screen
};

export class IbisHost {
  readonly kidId: string;
  private deps: HostDeps;
  private messages: IbisMessage[] = [];
  private talk: TalkEpisode | null = null;
  private warm: TalkEpisode | null = null;
  private practice: PracticeEpisode | null = null;
  private closing = new Map<TalkEpisode, Promise<void>>(); // talks that are writing their note before they end
  private closingDown = false; // the app quits: no new talks
  private closed = false;      // close() ran: nothing starts or shows any more
  private practiceView?: TutorView;
  private owner: "talk" | "practice" | null = null;
  private offSince = 0;          // when Claude was found missing (0 = Claude is there)
  private page = "today";
  private sentPage = "";
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(kidId: string, deps: HostDeps) {
    this.kidId = kidId;
    this.deps = deps;
  }

  // ---------- The view of the panel ----------
  view(): IbisView {
    const ep = this.owner === "practice" ? this.practice : this.talk;
    const status: IbisView["status"] = this.offSince && this.owner !== "practice" ? "off"
      : ep && (ep.status === "starting" || ep.status === "thinking") ? ep.status : "waiting";
    return { status, owner: this.owner, messages: this.messages.slice(-30), practice: this.practiceView };
  }

  private changed(): void { if (!this.closed) this.deps.push(this.view()); } // a closed host never touches the panel again

  private add(message: IbisMessage): void {
    this.messages.push(message);
    if (this.messages.length > KEEP_MESSAGES) this.messages.splice(0, this.messages.length - KEEP_MESSAGES);
    this.changed();
  }

  // ---------- Talk episodes ----------
  private startTalk(first: string): TalkEpisode {
    const ep: TalkEpisode = new TalkEpisode(this.kidId, {
      // A failed episode (Claude not logged in, no answer in time …) is gone: claude.ts does not report the end after stop().
      onChange: () => { if (ep.status === "failed") this.talkGone(ep); this.changed(); },
      onSay: (text, options, form) => {
        if (ep !== this.talk || this.owner === "practice") return false;
        this.add({ from: "ibis", text, options, form });
        return true;
      },
      onOpenPage: (page, focus) => {
        if (ep !== this.talk || this.owner === "practice") return false; // never pull the kid out of a practice
        this.page = page;
        this.deps.openPage(page, focus);
        return true;
      },
      page: () => this.page,
      startPractice: (input) => {
        if (ep !== this.talk) return Promise.reject(new Error("This conversation has ended. Do not start a practice."));
        return this.startPractice(input);
      },
      print: (html) => (this.deps.print ? this.deps.print(html) : Promise.resolve(Buffer.from(""))),
      openFile: (file) => this.deps.openFile?.(file),
      news: () => this.deps.news?.(),
    });
    this.deps.server.add(ep);
    const conversation = this.deps.start({
      instructions: TALK_INSTRUCTIONS, folder: kidFolder(this.kidId), tools: ["Skill", "Read"], allowed: ["mcp__ibis", "Skill"],
      mcpConfig: this.deps.server.mcpConfig(ep), model: this.deps.model,
      onTurnEnd: (ok, error) => { ep.turnEnded(ok, error); this.afterTurn(ep); },
      onExit: (error) => { ep.exited(error); this.talkGone(ep); },
    });
    ep.connect(conversation);
    ep.tell(first);
    return ep;
  }

  private afterTurn(ep: TalkEpisode): void {
    if (ep.okTurns) this.offSince = 0;
    if (ep === this.talk && ep.turns >= TALK_MAX_TURNS) this.retire(ep);
    else if (ep === this.talk) this.touch();
    this.changed();
  }

  private talkGone(ep: TalkEpisode): void {
    if (ep.status !== "failed" && ep.status !== "done") ep.exited(); // make sure it counts as ended
    this.deps.server.remove(ep);
    if (ep.okTurns === 0 && ep.error) this.offSince = Date.now(); // Claude did not even answer once
    if (ep === this.talk) this.talk = null;
    if (ep === this.warm) this.warm = null;
    this.changed();
  }

  // Ends a talk episode: first Ibis writes its note into the journal (all waiting together at most `wait` ms).
  // The episode stays in `closing` until it is stopped, so quitting the app can still wait for its note.
  private retire(ep: TalkEpisode, wait = NOTE_WAIT_MS): Promise<void> {
    if (ep === this.talk) this.talk = null;
    const running = this.closing.get(ep);
    if (running) return running;
    const done = this.writeNoteAndStop(ep, wait).finally(() => this.closing.delete(ep));
    this.closing.set(ep, done);
    return done;
  }

  // Also a talk whose first turn still runs: the note request waits behind it.
  private static wantsNote(ep: TalkEpisode): boolean { return ep.isOpen && !ep.noted && ep.heard; }

  private async writeNoteAndStop(ep: TalkEpisode, wait: number): Promise<void> {
    if (IbisHost.wantsNote(ep)) {
      // The note request waits behind a running turn and goes together with queued messages.
      // We wait until the note is written or Claude has nothing left to do, at most until the deadline.
      const deadline = Date.now() + wait;
      ep.tell(notePrompt);
      while (ep.isOpen && !ep.noted && ep.isBusy && Date.now() < deadline) await ep.waitForTurn(deadline - Date.now());
      // No note after all (Claude too slow or gone): what the kid wrote reaches the next talk as an event.
      if (!ep.noted && ep.kidTexts.length) await pushEvent(this.kidId, "A talk ended without a note. The kid wrote: " + ep.kidTexts.join(" / ")).catch(() => {});
    }
    ep.stop();
    this.deps.server.remove(ep);
    this.changed();
  }

  // Restart the idle clock: a talk episode with no activity for TALK_IDLE_MS ends.
  private touch(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => { if (this.talk) this.retire(this.talk); }, TALK_IDLE_MS);
    this.idleTimer.unref?.();
  }

  private claudeMissing(): boolean { return this.offSince > 0 && Date.now() - this.offSince < RETRY_AFTER_MS; }

  // ---------- What the kid does ----------
  // The app opened (or the kid came back): Ibis greets, if no conversation is running.
  open(page: string): void {
    this.page = page;
    if (this.closingDown) return;
    if (this.owner === "practice" || (this.talk && this.talk.isOpen) || this.claudeMissing()) return this.changed();
    this.owner = "talk";
    this.talk = this.startTalk(greetPrompt(page));
    this.sentPage = page;
    this.touch();
    this.changed();
  }

  setPage(page: string): void { this.page = page; }

  kidSays(text: string, page: string): void {
    const t = String(text).trim().slice(0, 500);
    if (!t) return;
    if (this.closingDown) { // Ibis is ending (quit, folder change): it reads this with the next overview
      this.add({ from: "kid", text: t });
      this.add({ from: "app", text: CLOSING_TEXT });
      pushEvent(this.kidId, "While Ibis was away, the kid wrote: " + t).catch(() => {});
      return;
    }
    this.page = page;
    // During a practice, questions belong to the task (shown there), not to the chat.
    if (this.owner === "practice" && this.practice?.isOpen) { this.practice.act({ type: "message", text: t }); return; }
    this.add({ from: "kid", text: t });
    if (this.claudeMissing()) { this.add({ from: "app", text: PAUSE_TEXT }); return; }
    const pageNote = page !== this.sentPage ? ` (page: ${page})` : "";
    this.sentPage = page;
    this.owner = "talk";
    if (!this.talk || !this.talk.isOpen) this.talk = this.startTalk(freshPrompt);
    this.talk.heard = true;
    this.talk.kidTexts.push(t.slice(0, 200));
    this.talk.tell(`[kid]${pageNote} ${t}`);
    this.touch();
  }

  // The kid filled in a planning form in the panel. Saved first, then Ibis hears what was chosen.
  async formAnswer(answer: IbisFormAnswer): Promise<void> {
    const message = [...this.messages].reverse().find((m) => m.form?.kind === answer.kind && !m.form.answered);
    if (!message?.form) throw new Error("No open form.");
    if (this.closingDown) throw new Error("Ibis Tutor wird gerade beendet.");
    let text: string, shown: string;
    if (answer.kind === "days" && message.form.kind === "days") {
      const allowed = new Set(message.form.days.filter((d) => !d.free).map((d) => d.date));
      const chosen = Object.fromEntries(Object.entries(answer.days || {}).filter(([d]) => allowed.has(d)));
      const saved = await setDayTimes(this.kidId, chosen, "ibis"); // "ibis": no extra event, Ibis gets the message below
      message.form.answered = Object.fromEntries(Object.entries(saved).filter(([d]) => allowed.has(d)));
      const form = message.form, answered = form.answered ?? {};
      const open = form.days.filter((d) => !d.free);
      text = "Zeit pro Tag: " + open.map((d) => `${d.date}: ${answered[d.date] ?? form.max} min`).join(", ") + " (other days are free)";
      const day = (date: string) => `${WEEKDAYS[toDate(date).getDay()]} ${toDate(date).getDate()}.${toDate(date).getMonth() + 1}.`;
      shown = open.map((d) => `${day(d.date)} ${(answered[d.date] ?? form.max) === 0 ? "keine Zeit" : (answered[d.date] ?? form.max) + " Min."}`).join(" · ");
    } else if (answer.kind === "topics" && message.form.kind === "topics") {
      const saved = await setTopicLevels(this.kidId, answer.goalId, answer.levels || {}, "ibis");
      message.form.answered = saved;
      const label = { known: "kann ich", unsure: "unsicher", new: "neu" };
      text = "Stoff: " + Object.entries(saved).map(([t, l]) => `${t}: ${label[l]}`).join("; ");
      shown = Object.entries(saved).map(([t, l]) => `${t}: ${label[l]}`).join(" · ");
    } else throw new Error("Wrong form.");
    if (this.closingDown) { // the app began to close while saving: saved, and Ibis reads it with the next overview
      await pushEvent(this.kidId, "Kid answered a planning form while Ibis was away: " + text).catch(() => {});
      this.changed(); // the form shows as answered
      return;
    }
    this.add({ from: "kid", text: shown }); // Levin sees a short summary, Ibis gets the exact dates
    if (this.claudeMissing()) { this.add({ from: "app", text: PAUSE_TEXT }); return; }
    this.owner = "talk";
    if (!this.talk || !this.talk.isOpen) this.talk = this.startTalk(freshPrompt);
    this.talk.heard = true;
    this.talk.tell("[kid] (form) " + text);
    this.touch();
  }

  // Something happened in the app. Returns true when Ibis got it now (else it goes to events.jsonl).
  appEvent(text: string): boolean {
    if (this.closingDown) return false; // into events.jsonl: the next talk reads it
    if (this.owner === "practice") return false; // into events.jsonl: the next overview reads it, nothing is lost on a crash
    if (this.talk && this.talk.isOpen && !this.claudeMissing()) { this.talk.heard = true; this.talk.tell("[app] " + text); this.touch(); return true; }
    return false;
  }

  // ---------- Practice ----------
  async startPractice(input: { subjectId?: string; stepId?: string; mode?: "learn" | "test" }): Promise<string> {
    if (this.closingDown) throw new Error("Ibis Tutor wird gerade beendet.");
    let subjectId = input.subjectId;
    const step = input.stepId ? (await readKidFile(this.kidId, "plan.json", [])).find((s) => s.id === input.stepId) : undefined;
    if (input.stepId && !step) throw new Error("Unknown step: " + input.stepId);
    if (step) subjectId = step.subject;
    const mode = input.mode ?? (step?.kind === "practiceTest" ? "test" : "learn");
    const subjects = await readKidFile(this.kidId, "subjects.json", []);
    const subject = subjectId ? subjects.find((s) => s.id === subjectId) : undefined;
    if (subjectId && !subject) throw new Error("Unknown subject: " + subjectId);
    if (this.closingDown) throw new Error("Ibis Tutor wird gerade beendet."); // the app began to close while we read the files
    // The practice before is saved first (it may have failed with answered tasks only in memory).
    const before = this.practice;
    this.practice = null;
    if (before && before.status !== "done") { before.stop(); await before.finish({ summary: "" }).catch(() => {}); this.deps.server.remove(before); }
    if (this.warm) { this.warm.stop(); this.deps.server.remove(this.warm); this.warm = null; } // never two prewarmed episodes
    if (this.closingDown) throw new Error("Ibis Tutor wird gerade beendet."); // the app began to close meanwhile

    const ep: PracticeEpisode = new PracticeEpisode(this.kidId, subject?.id ?? null, {
      onView: (v) => { if (ep === this.practice) { this.practiceView = v; this.changed(); } },
      onFinished: (summary, right, total) => { if (ep === this.practice) this.endPractice(summary, right, total); },
    }, { stepId: step?.id, goalId: step?.goalId, mode });
    this.practice = ep;
    this.owner = "practice";
    this.deps.server.add(ep);
    const conversation = this.deps.start({
      instructions: PRACTICE_INSTRUCTIONS, folder: kidFolder(this.kidId), tools: ["Skill", "Read"], allowed: ["mcp__ibis", "Skill"],
      mcpConfig: this.deps.server.mcpConfig(ep), model: this.deps.model,
      onTurnEnd: (ok, error) => { ep.turnEnded(ok, error); this.changed(); },
      onExit: (error) => { ep.exited(error); this.deps.server.remove(ep); this.changed(); },
    });
    ep.connect(conversation);
    const about = step ? ` It is the plan step "${step.title}" (kind ${step.kind}, about ${step.minutes} minutes${step.focus.length ? ", focus: " + step.focus.join(", ") : ""}).` : "";
    const test = mode === "test" ? " This is a PRACTICE TEST (test mode): no hints, no feedback per task, about 8–12 tasks like in a real exam, then finish_session." : "";
    ep.tell((subject
      ? `[app] A new practice session starts. Subject: ${subject.name} (id ${subject.id}).`
      : "[app] A new practice session starts. The kid did not choose a subject: pick one with choose_subject.") + about + test + " Load the skill ibis:practice-session and begin.");
    this.practiceView = await ep.view();

    // The talk episode ends (with its note), and a fresh one gets ready in the background.
    if (this.talk) this.retire(this.talk);
    this.talk = null;
    if (this.closingDown) { // the app began to close while the practice started: it ends right away
      ep.stop();
      this.deps.server.remove(ep);
      if (this.practice === ep) { this.practice = null; this.practiceView = undefined; this.owner = null; }
      return "The app is closing.";
    }
    if (!this.claudeMissing()) this.warm = this.startTalk(warmPrompt);
    this.changed();
    return "Practice started. The panel belongs to the practice now.";
  }

  practiceAct(action: TutorAction): Promise<void> {
    if (!this.practice) throw new Error("Keine Übung offen.");
    return this.practice.act(action);
  }

  private endPractice(summary: string, right: number, total: number): void {
    this.owner = "talk";
    const ep = this.warm && this.warm.isOpen ? this.warm : null;
    this.warm = null;
    const message = `[app] Practice finished: ${right} of ${total} right on the first try.${summary ? " Summary: " + summary : ""}` +
      " Call get_overview again (there may be new events), adapt the plan if needed, tell the kid in one sentence and offer the next step.";
    if (this.practice) this.deps.server.remove(this.practice);
    if (this.claudeMissing() || this.closingDown) {
      if (ep) { ep.stop(); this.deps.server.remove(ep); } // the prewarmed talk is not needed any more
      this.changed();
      return;
    }
    this.talk = ep ?? this.startTalk(freshPrompt);
    this.talk.heard = true;
    this.talk.tell(message);
    this.touch();
    this.changed();
  }

  // ---------- End ----------
  // A talk that would lose its journal note when the app quits now (the open one, or one that is ending).
  get needsNote(): boolean {
    return (!!this.talk && IbisHost.wantsNote(this.talk)) || [...this.closing.keys()].some((ep) => ep.isOpen);
  }

  // The app quits: open talks write their note first (all together at most `ms`), so the next start knows what happened.
  async closeWithNote(ms = QUIT_NOTE_MS): Promise<void> {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.closingDown = true; // from now on nothing starts a new talk
    if (this.talk) this.retire(this.talk, ms);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); });
    const ending = [...this.closing.values()];
    await Promise.race([Promise.all(ending), limit]);
    clearTimeout(timer);
    this.close();
    await Promise.all(ending); // stopped now, so this is quick: a talk without a note still saves what the kid wrote
  }

  close(): void {
    this.closingDown = this.closed = true;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    for (const ep of [this.talk, this.warm, this.practice, ...this.closing.keys()]) if (ep) { ep.stop(); this.deps.server.remove(ep); }
    this.talk = this.warm = this.practice = null;
  }
}
