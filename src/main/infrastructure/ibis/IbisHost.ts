// host.ts – Ibis next to the kid: the panel on every page, and the conversations behind it.
//
//   kid types / clicks ──▶ IbisHost ──▶ the episode that owns the panel ──▶ Claude Code
//   Claude's tools ──▶ episode ──▶ IbisHost ──▶ panel (view)
//
// One episode owns the panel at a time:
//  • talk: greeting, planning, questions. Ends after 15 minutes without activity or 30 turns,
//    after writing a note into the journal. The next message starts a fresh one.
//  • practice: a practice session. While it runs, a new talk episode is started in the background
//    ("prewarmed"), so Ibis is ready at once when the practice is over.
// Things the kid does by hand (adds an exam …) reach Ibis as [app] events (see appEvent).
//
// The panel only shows the messages since the app started: every start begins with an empty panel and
// the greeting. What Ibis must remember lives in files (journal, plan, events), not in the chat.
// Every message of a talk is written down at once (transcript.ts). A talk that ends without a note
// (closed, crashed, Claude did not answer) still reaches the journal: the app writes its last messages there.

import { toDate, WEEKDAYS } from '../../../shared/contracts/dates.ts';
import type { IbisFormAnswer, IbisPage, PracticeStart, TutorAction } from '../../../shared/contracts/inputs.ts';
import type { IbisMessage, IbisView, TutorView } from '../../../shared/views/ibis.ts';
import { canonicalTopic, scopeEnough, scopeItems } from '../../../shared/views/topics.ts';
import { SetDayTimesCommand } from '../../application/goals/commands/SetDayTimes.ts';
import { SetTopicLevelsCommand } from '../../application/goals/commands/SetTopicLevels.ts';
import { GetPracticeScopeQuery } from '../../application/topics/queries/GetPracticeScope.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Conversation, ConversationJob } from '../claude/claude.ts';
import { findTopic, readTopics, scopeText } from '../content/topics.ts';
import { eventLog } from '../events/JsonlEventLog.ts';
import { kidFolder, readKidFile } from '../persistence/storage.ts';
import { mediatorFor } from '../system/mediator.ts';
import { PracticeEpisode } from './PracticeEpisode.ts';
import {
  freshPrompt,
  greetPrompt,
  notePrompt,
  PAUSE_TEXT,
  PRACTICE_INSTRUCTIONS,
  TALK_INSTRUCTIONS,
  warmPrompt,
} from './prompts.ts';
import { TalkEpisode } from './TalkEpisode.ts';
import { currentNumber, record, toJournal, type TranscriptFrom } from './transcript.ts';

export const TALK_IDLE_MS = 15 * 60_000;
export const TALK_MAX_TURNS = 30;
const NOTE_WAIT_MS = 20_000;
const RETRY_AFTER_MS = 2 * 60_000; // when Claude was not there, try again after this time
const KEEP_MESSAGES = 60; // in memory only, for this app start

type Episode = TalkEpisode | PracticeEpisode;
export type ServerLike = { add(e: Episode): void; remove(e: Episode): void; mcpConfig(e: Episode): object };
export type HostDeps = {
  start: (job: ConversationJob) => Conversation; // starts Claude (a fake one in tests)
  push: (view: IbisView) => void; // send the panel view to the screen
  openPage: (page: IbisPage, focus?: string) => void;
  server: ServerLike;
  model?: string;
  print?: (html: string) => Promise<Buffer>;
  openFile?: (file: string) => void;
  news?: () => void; // plan or worksheets changed: reload the screen
  recheckClaude?: () => void; // Claude did not answer, or answers again: check it (tools.ts), so the panel says the truth
};

export class IbisHost {
  readonly kidId: string;
  private deps: HostDeps;
  private messages: IbisMessage[] = [];
  private talk: TalkEpisode | null = null;
  private warm: TalkEpisode | null = null;
  private practice: PracticeEpisode | null = null;
  private covers = ''; // what the open practice covers, in words (topics.ts, scopeText): named again when it ends
  private practiceView?: TutorView;
  private owner: 'talk' | 'practice' | null = null;
  private offSince = 0; // when Claude was found missing (0 = Claude is there)
  private page = 'today';
  private sentPage = '';
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(kidId: string, deps: HostDeps) {
    this.kidId = kidId;
    this.deps = deps;
  }

  // ---------- The view of the panel ----------
  view(): IbisView {
    const ep = this.owner === 'practice' ? this.practice : this.talk;
    const status: IbisView['status'] =
      this.offSince && this.owner !== 'practice'
        ? 'off'
        : ep && (ep.status === 'starting' || ep.status === 'thinking')
          ? ep.status
          : 'waiting';
    return { status, owner: this.owner, messages: this.messages.slice(-30), practice: this.practiceView };
  }

  private changed(): void {
    this.deps.push(this.view());
  }

  private add(message: IbisMessage): void {
    this.messages.push(message);
    if (this.messages.length > KEEP_MESSAGES) this.messages.splice(0, this.messages.length - KEEP_MESSAGES);
    this.changed();
  }

  // ---------- Talk episodes ----------
  private startTalk(first: string): TalkEpisode {
    const ep: TalkEpisode = new TalkEpisode(this.kidId, {
      // A failed episode (Claude not logged in, no answer in time …) is gone: claude.ts does not report the end after stop().
      onChange: () => {
        if (ep.status === 'failed') this.talkGone(ep);
        this.changed();
      },
      onSay: (text, options, form) => {
        if (ep !== this.talk || this.owner === 'practice') return false;
        this.add({ from: 'ibis', text, options, form });
        this.remember(ep, 'ibis', text);
        return true;
      },
      onOpenPage: (page, focus) => {
        if (ep !== this.talk || this.owner === 'practice') return false; // never pull the kid out of a practice
        this.page = page;
        this.deps.openPage(page, focus);
        return true;
      },
      page: () => this.page,
      // A talk that is ending may not start a practice any more (it would replace the kid's practice).
      startPractice: (input) =>
        ep === this.talk ? this.startPractice(input) : Promise.reject(new Error('This conversation has ended.')),
      print: (html) => (this.deps.print ? this.deps.print(html) : Promise.resolve(Buffer.from(''))),
      openFile: (file) => this.deps.openFile?.(file),
      news: () => this.deps.news?.(),
    });
    this.deps.server.add(ep);
    const conversation = this.deps.start({
      instructions: TALK_INSTRUCTIONS,
      folder: kidFolder(this.kidId),
      tools: ['Skill', 'Read'],
      allowed: ['mcp__ibis', 'Skill'],
      mcpConfig: this.deps.server.mcpConfig(ep),
      model: this.deps.model,
      onTurnEnd: (ok, error) => {
        ep.turnEnded(ok, error);
        this.afterTurn(ep);
      },
      onExit: (error) => {
        ep.exited(error);
        this.talkGone(ep);
      },
    });
    ep.connect(conversation);
    ep.tell(first);
    return ep;
  }

  private remember(ep: TalkEpisode, from: TranscriptFrom, text: string): void {
    record(this.kidId, ep.id, from, text).catch(() => {}); // a full disk must not stop the talk
    if (from === 'kid') ep.lastKid = currentNumber(); // record() numbers the line at once
  }

  // The talk is over. Whatever was said after its last note goes into the journal (see transcript.ts).
  private keepInJournal(ep: TalkEpisode): void {
    toJournal(this.kidId, ep.id).catch(() => {});
  }

  private afterTurn(ep: TalkEpisode): void {
    if (ep.okTurns && this.offSince) {
      this.offSince = 0;
      this.deps.recheckClaude?.();
    } // works again (e.g. logged in in the Terminal)
    if (ep === this.talk && ep.turns >= TALK_MAX_TURNS) void this.retire(ep);
    else if (ep === this.talk) this.touch();
    this.changed();
  }

  private talkGone(ep: TalkEpisode): void {
    if (ep.status !== 'failed' && ep.status !== 'done') ep.exited(); // make sure it counts as ended
    this.deps.server.remove(ep);
    if (ep.okTurns === 0 && ep.error) {
      // Claude did not even answer once
      if (!this.claudeMissing()) this.deps.recheckClaude?.(); // ask why only once per failure (this runs twice for one end)
      this.offSince = Date.now();
    }
    if (ep === this.talk) this.talk = null;
    if (ep === this.warm) this.warm = null;
    this.keepInJournal(ep);
    this.changed();
  }

  // Ends a talk episode: first Ibis writes its note into the journal. If Claude is slower than NOTE_WAIT_MS,
  // the talk is stopped (a late note never arrives) and the app keeps the messages itself (keepInJournal).
  private async retire(ep: TalkEpisode): Promise<void> {
    if (ep === this.talk) this.talk = null;
    if (ep.isOpen && ep.needsNote && ep.okTurns > 0) {
      await ep.waitForTurn(NOTE_WAIT_MS);
      ep.tell(notePrompt);
      await ep.waitForTurn(NOTE_WAIT_MS);
    }
    ep.stop();
    this.deps.server.remove(ep);
    this.keepInJournal(ep);
    this.changed();
  }

  // Restart the idle clock: a talk episode with no activity for TALK_IDLE_MS ends.
  private touch(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.talk) void this.retire(this.talk);
    }, TALK_IDLE_MS);
    this.idleTimer.unref?.();
  }

  private claudeMissing(): boolean {
    return this.offSince > 0 && Date.now() - this.offSince < RETRY_AFTER_MS;
  }

  // ---------- What the kid does ----------
  // The app opened (or the kid came back): Ibis greets, if no conversation is running.
  open(page: string): void {
    this.page = page;
    if (this.owner === 'practice' || (this.talk && this.talk.isOpen) || this.claudeMissing()) return this.changed();
    this.owner = 'talk';
    this.talk = this.startTalk(greetPrompt(page));
    this.sentPage = page;
    this.touch();
    this.changed();
  }

  setPage(page: string): void {
    this.page = page;
  }

  // Claude Code is ready again (installed or logged in from the app): no waiting for RETRY_AFTER_MS.
  // The talk starts at the next open; the Ibis panel on screen opens at once (IbisPanel.tsx), so only the kid
  // who is there gets a greeting.
  claudeBack(): void {
    this.offSince = 0;
  }

  kidSays(text: string, page: string): void {
    const t = String(text).trim().slice(0, 500);
    if (!t) return;
    this.page = page;
    // During a practice, questions belong to the task (shown there), not to the chat.
    if (this.owner === 'practice' && this.practice?.isOpen) {
      void this.practice.act({ type: 'message', text: t });
      return;
    }
    this.add({ from: 'kid', text: t });
    if (this.claudeMissing()) {
      this.pausedMessage(t);
      return;
    }
    const pageNote = page !== this.sentPage ? ` (page: ${page})` : '';
    this.sentPage = page;
    this.owner = 'talk';
    if (!this.talk || !this.talk.isOpen) this.talk = this.startTalk(freshPrompt);
    this.remember(this.talk, 'kid', t);
    this.talk.tell(`[kid]${pageNote} ${t}`);
    this.touch();
  }

  // Claude is not there: the kid sees the pause, and the next talk hears what the kid wrote (an event).
  private pausedMessage(text: string): void {
    this.add({ from: 'app', text: PAUSE_TEXT });
    eventLog.tell(this.kidId, { type: 'KidWroteWhileAway', text }).catch(() => {});
  }

  // The kid filled in a planning form in the panel. Saved first, then Ibis hears what was chosen.
  async formAnswer(answer: IbisFormAnswer): Promise<void> {
    const message = [...this.messages].reverse().find((m) => m.form?.kind === answer.kind && !m.form.answered);
    if (!message?.form) throw new Error('No open form.');
    let text: string, shown: string;
    if (answer.kind === 'days' && message.form.kind === 'days') {
      const allowed = new Set(message.form.days.filter((d) => !d.free).map((d) => d.date));
      const chosen = Object.fromEntries(Object.entries(answer.days || {}).filter(([d]) => allowed.has(d)));
      const saved = await mediatorFor('ibis').send(SetDayTimesCommand, { kidId: this.kidId, days: chosen }); // Ibis gets the message below
      message.form.answered = Object.fromEntries(Object.entries(saved).filter(([d]) => allowed.has(d)));
      const form = message.form,
        answered = form.answered ?? {};
      const open = form.days.filter((d) => !d.free);
      text =
        'Zeit pro Tag: ' +
        open.map((d) => `${d.date}: ${answered[d.date] ?? form.max} min`).join(', ') +
        ' (other days are free)';
      const day = (date: string) =>
        `${WEEKDAYS[toDate(date).getDay()]} ${toDate(date).getDate()}.${toDate(date).getMonth() + 1}.`;
      shown = open
        .map(
          (d) =>
            `${day(d.date)} ${(answered[d.date] ?? form.max) === 0 ? 'keine Zeit' : (answered[d.date] ?? form.max) + ' Min.'}`,
        )
        .join(' · ');
    } else if (answer.kind === 'topics' && message.form.kind === 'topics') {
      const saved = await mediatorFor('ibis').send(SetTopicLevelsCommand, {
        kidId: this.kidId,
        goalId: answer.goalId,
        levels: answer.levels || {},
      });
      message.form.answered = saved;
      const label = { known: 'kann ich', unsure: 'unsicher', new: 'neu' };
      // the topics of the form, in its order; a key that was merged meanwhile is saved under the topic it went into
      // (setTopicLevels), so it is looked up the same way
      const all = await readTopics(this.kidId);
      const rated = message.form.topics
        .map((t) => ({ t, key: canonicalTopic(all, t.topic)?.id ?? t.topic }))
        .filter(({ key }) => saved[key])
        .map(({ t, key }) => ({ key, name: t.label ?? t.topic, level: label[saved[key]] }));
      text = 'Stoff: ' + rated.map((t) => `${t.name}${t.name !== t.key ? ` (${t.key})` : ''}: ${t.level}`).join('; ');
      shown = rated.map((t) => `${t.name}: ${t.level}`).join(' · ');
    } else throw new Error('Wrong form.');
    this.add({ from: 'kid', text: shown }); // Levin sees a short summary, Ibis gets the exact dates
    if (this.claudeMissing()) {
      this.pausedMessage('(form) ' + text);
      return;
    }
    this.owner = 'talk';
    if (!this.talk || !this.talk.isOpen) this.talk = this.startTalk(freshPrompt);
    this.remember(this.talk, 'kid', shown);
    this.talk.tell('[kid] (form) ' + text);
    this.touch();
  }

  // Something happened in the app. Returns true when Ibis got it now (else it goes to events.jsonl).
  appEvent(text: string): boolean {
    if (this.owner === 'practice') return false; // into events.jsonl: the next overview reads it, nothing is lost on a crash
    if (this.talk && this.talk.isOpen && !this.claudeMissing()) {
      this.remember(this.talk, 'app', text); // if no note covers it, it goes back to events.jsonl (transcript.ts)
      this.talk.tell('[app] ' + text);
      this.touch();
      return true;
    }
    return false;
  }

  // ---------- Practice ----------
  // wholeSubject: the kid chose to practise the whole subject this once, because the step's scope has nothing yet.
  async startPractice(input: PracticeStart): Promise<string> {
    let subjectId = input.subjectId;
    // A practice on one topic: only its tasks and words (the topic page). A plan step wins: then its own topic is used, if it has one.
    const topic = input.topicId && !input.stepId ? await findTopic(this.kidId, input.topicId) : undefined;
    if (input.topicId && !input.stepId && !topic)
      throw new KidError('Dieses Thema gibt es nicht mehr. Lade die Seite neu.');
    if (topic && subjectId && topic.subject !== subjectId)
      throw new KidError('Dieses Thema gehört zu einem anderen Fach.');
    if (topic) subjectId = topic.subject;
    const step = input.stepId
      ? (await readKidFile(this.kidId, 'plan.json', [])).find((s) => s.id === input.stepId)
      : undefined;
    if (input.stepId && !step) throw new Error('Unknown step: ' + input.stepId);
    if (step) subjectId = step.subject;
    // A learning goal: its topics, mixed. The order everywhere: step, topic, goal (shared/topics.ts, practicePage).
    // A topic wins over a goal given with it (as on the practice page, which knows one of them): no special case.
    const goals = await readKidFile(this.kidId, 'goals.json', []);
    const goal =
      input.goalId && !step && !topic ? goals.find((g) => g.id === input.goalId && g.status === 'active') : undefined;
    if (input.goalId && !step && !topic && !goal)
      throw new KidError('Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.');
    if (goal && subjectId && goal.subject !== subjectId)
      throw new KidError('Dieses Lernziel gehört zu einem anderen Fach.');
    if (goal) subjectId = goal.subject;
    const mode = input.mode ?? (step?.kind === 'practiceTest' ? 'test' : 'learn');
    const subjects = await readKidFile(this.kidId, 'subjects.json', []);
    const subject = subjectId ? subjects.find((s) => s.id === subjectId) : undefined;
    if (subjectId && !subject)
      throw new KidError(
        topic ? 'Das Fach dieses Themas gibt es nicht mehr.' : 'Dieses Fach gibt es nicht mehr. Lade die Seite neu.',
      );
    // The scope (shared/topics.ts): a step's topic or its goal's topics, a topic page's topic, else the whole subject.
    // Never widened by itself: an empty scope is said, and the kid chooses the whole subject (wholeSubject).
    const scopeOf = async (ask: { stepId: string } | { goalId: string }) =>
      (await mediatorFor('app').send(GetPracticeScopeQuery, {
        kidId: this.kidId,
        subjectId: subjectId ?? '',
        ...ask,
      })) ?? [];
    const scope = input.wholeSubject
      ? []
      : step
        ? await scopeOf({ stepId: step.id })
        : topic
          ? [topic.id]
          : goal
            ? await scopeOf({ goalId: goal.id })
            : [];
    const all = await readTopics(this.kidId); // read once: everything below is worked out from it, without waiting
    if (scope.length && subject) {
      const words = await readKidFile(this.kidId, 'words.json', []),
        tasks = await readKidFile(this.kidId, 'tasks.json', []);
      const n = <T extends { subject: string; topicId?: string }>(items: T[]) =>
        scopeItems(all, subject.id, scope, items).length;
      if (!scopeEnough(step?.kind === 'flashcards' ? 'flashcards' : 'screen', n(tasks), n(words))) {
        const names = scope
          .map((id) => all.find((t) => t.id === id)?.name)
          .filter(Boolean)
          .join(', ');
        throw new KidError(
          `Zu «${names}» gibt es noch nichts zum Üben. Lass Ibis Übungen dazu machen, oder übe diesmal das ganze Fach.`,
        );
      }
    }
    // The practice before is saved first (it may have failed with answered tasks only in memory).
    const before = this.practice;
    this.practice = null;
    if (before && before.status !== 'done') {
      before.stop();
      await before.finish({ summary: '' }).catch(() => {});
      this.deps.server.remove(before);
    }
    if (this.warm) {
      this.warm.stop();
      this.deps.server.remove(this.warm);
      this.warm = null;
    } // never two prewarmed episodes

    const ep: PracticeEpisode = new PracticeEpisode(
      this.kidId,
      subject?.id ?? null,
      {
        onView: (v) => {
          if (ep === this.practice) {
            this.practiceView = v;
            this.changed();
          }
        },
        onFinished: (summary, right, total) => {
          if (ep === this.practice) this.endPractice(summary, right, total);
        },
      },
      {
        stepId: step?.id,
        goalId: input.wholeSubject ? undefined : (step?.goalId ?? goal?.id),
        topicIds: scope,
        mode,
        again: input,
      },
    ); // widened: it counts for no goal
    this.practice = ep;
    this.covers = input.wholeSubject
      ? 'the whole subject'
      : scopeText(all, goals, { goalId: step?.goalId ?? goal?.id, topicIds: scope });
    this.owner = 'practice';
    this.deps.server.add(ep);
    const conversation = this.deps.start({
      instructions: PRACTICE_INSTRUCTIONS,
      folder: kidFolder(this.kidId),
      tools: ['Skill', 'Read'],
      allowed: ['mcp__ibis', 'Skill'],
      mcpConfig: this.deps.server.mcpConfig(ep),
      model: this.deps.model,
      onTurnEnd: (ok, error) => {
        ep.turnEnded(ok, error);
        this.changed();
      },
      onExit: (error) => {
        ep.exited(error);
        this.deps.server.remove(ep);
        this.changed();
      },
    });
    ep.connect(conversation);
    // What Ibis hears comes from the scope that is practised, the kid's choice of the whole subject included.
    const covers = scopeText(all, goals, { topicIds: scope });
    // widened: it counts for no goal, so Ibis is not told it is for one
    const about =
      (step
        ? ` It is the plan step "${step.title}" (kind ${step.kind}, about ${step.minutes} minutes${step.focus.length ? ', focus: ' + step.focus.join(', ') : ''}).`
        : goal && !input.wholeSubject
          ? ` It is for the learning goal "${goal.title}".`
          : '') +
      (input.wholeSubject
        ? ' The kid chose the whole subject this once (the planned topics have too little): list_tasks and list_due_words show the whole subject.'
        : covers
          ? ` Only the ${covers}: list_tasks, list_due_words and get_learner show only their tasks and words.`
          : '');
    const test =
      mode === 'test'
        ? ' This is a PRACTICE TEST (test mode): no hints, no feedback per task, about 8–12 tasks like in a real exam, then finish_session.'
        : '';
    ep.tell(
      (subject
        ? `[app] A new practice session starts. Subject: ${subject.name} (id ${subject.id}).`
        : '[app] A new practice session starts. The kid did not choose a subject: pick one with choose_subject.') +
        about +
        test +
        ' Load the skill ibis:practice-session and begin.',
    );
    this.practiceView = await ep.view();

    // The talk episode ends (with its note), and a fresh one gets ready in the background.
    if (this.talk) void this.retire(this.talk);
    this.talk = null;
    if (!this.claudeMissing()) this.warm = this.startTalk(warmPrompt);
    this.changed();
    return 'Practice started. The panel belongs to the practice now.';
  }

  practiceAct(action: TutorAction): Promise<void> {
    if (!this.practice) throw new KidError('Keine Übung offen.');
    return this.practice.act(action);
  }

  private endPractice(summary: string, right: number, total: number): void {
    this.owner = 'talk';
    const ep = this.warm && this.warm.isOpen ? this.warm : null;
    this.warm = null;
    const message =
      `[app] Practice finished${this.covers ? ` (${this.covers})` : ''}: ${right} of ${total} right on the first try.${summary ? ' Summary: ' + summary : ''}` +
      ' Call get_overview again (there may be new events), adapt the plan if needed, tell the kid in one sentence and offer the next step.';
    if (this.practice) this.deps.server.remove(this.practice);
    if (this.claudeMissing()) {
      if (ep) {
        ep.stop();
        this.deps.server.remove(ep);
        this.keepInJournal(ep);
      } // the prewarmed talk is not needed
      this.changed();
      return;
    }
    this.talk = ep ?? this.startTalk(freshPrompt);
    this.talk.tell(message);
    this.touch();
    this.changed();
  }

  // ---------- End ----------
  close(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    for (const ep of [this.talk, this.warm, this.practice])
      if (ep) {
        ep.stop();
        this.deps.server.remove(ep);
      }
    this.talk = this.warm = this.practice = null;
  }
}
