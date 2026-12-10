import { toDate, WEEKDAYS } from '../../../shared/contracts/dates.ts';
import type { IbisFormAnswer, IbisPage, PracticeStart, TutorAction } from '../../../shared/contracts/inputs.ts';
import type { IbisMessage, IbisView, TutorView } from '../../../shared/views/ibis.ts';
import { SetDayTimesCommand } from '../../application/goals/commands/SetDayTimes.ts';
import { SetTopicLevelsCommand } from '../../application/goals/commands/SetTopicLevels.ts';
import { GetPracticeScopeQuery } from '../../application/topics/queries/GetPracticeScope.ts';
import { scopeText } from '../../application/topics/scopeText.ts';
import { KidError } from '../../domain/KidError.ts';
import { scopeEnough, scopeItems } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { Conversation, ConversationJob } from '../claude/claude.ts';
import { findTopic, readTopics } from '../content/topics.ts';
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
const RETRY_AFTER_MS = 2 * 60_000;
const KEEP_MESSAGES = 60;

type Episode = TalkEpisode | PracticeEpisode;
export type ServerLike = { add(e: Episode): void; remove(e: Episode): void; mcpConfig(e: Episode): object };
export type HostDeps = {
  start: (job: ConversationJob) => Conversation;
  push: (view: IbisView) => void;
  openPage: (page: IbisPage, focus?: string) => void;
  server: ServerLike;
  model?: string;
  print?: (html: string) => Promise<Buffer>;
  openFile?: (file: string) => void;
  news?: () => void;
  recheckClaude?: () => void;
};

export class IbisHost {
  readonly kidId: string;
  private deps: HostDeps;
  private messages: IbisMessage[] = [];
  private talk: TalkEpisode | null = null;
  private warm: TalkEpisode | null = null;
  private practice: PracticeEpisode | null = null;
  private covers = '';
  private practiceView?: TutorView;
  private owner: 'talk' | 'practice' | null = null;
  private offSince = 0;
  private page = 'today';
  private sentPage = '';
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(kidId: string, deps: HostDeps) {
    this.kidId = kidId;
    this.deps = deps;
  }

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

  private startTalk(first: string): TalkEpisode {
    const ep: TalkEpisode = new TalkEpisode(this.kidId, {
      // Why: claude.ts does not report the end after stop(), so a failed episode must be cleaned up here.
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
        if (ep !== this.talk || this.owner === 'practice') return false;
        this.page = page;
        this.deps.openPage(page, focus);
        return true;
      },
      page: () => this.page,
      // Why: a talk that is ending may not start a practice any more: it would replace the kid's practice.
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
    // Why: a full disk must not stop the talk. record() numbers the line at once, so currentNumber() is its number.
    record(this.kidId, ep.id, from, text).catch(() => {});
    if (from === 'kid') ep.lastKid = currentNumber();
  }

  private keepInJournal(ep: TalkEpisode): void {
    toJournal(this.kidId, ep.id).catch(() => {});
  }

  private afterTurn(ep: TalkEpisode): void {
    if (ep.okTurns && this.offSince) {
      this.offSince = 0;
      this.deps.recheckClaude?.();
    }
    if (ep === this.talk && ep.turns >= TALK_MAX_TURNS) void this.retire(ep);
    else if (ep === this.talk) this.touch();
    this.changed();
  }

  private talkGone(ep: TalkEpisode): void {
    if (ep.status !== 'failed' && ep.status !== 'done') ep.exited();
    this.deps.server.remove(ep);
    if (ep.okTurns === 0 && ep.error) {
      // Why: this runs twice for one end, so ask only once per failure.
      if (!this.claudeMissing()) this.deps.recheckClaude?.();
      this.offSince = Date.now();
    }
    if (ep === this.talk) this.talk = null;
    if (ep === this.warm) this.warm = null;
    this.keepInJournal(ep);
    this.changed();
  }

  // Why: stopped even without a note after NOTE_WAIT_MS (a late note never arrives); keepInJournal keeps the messages.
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

  // Why: no talk starts here but at the next open (IbisPanel.tsx opens at once), so only the kid who is there
  // gets a greeting.
  claudeBack(): void {
    this.offSince = 0;
  }

  kidSays(text: string, page: string): void {
    const t = String(text).trim().slice(0, 500);
    if (!t) return;
    this.page = page;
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

  private pausedMessage(text: string): void {
    this.add({ from: 'app', text: PAUSE_TEXT });
    eventLog.tell(this.kidId, { type: 'KidWroteWhileAway', text }).catch(() => {});
  }

  async formAnswer(answer: IbisFormAnswer): Promise<void> {
    const message = [...this.messages].reverse().find((m) => m.form?.kind === answer.kind && !m.form.answered);
    if (!message?.form) throw new Error('No open form.');
    let text: string, shown: string;
    if (answer.kind === 'days' && message.form.kind === 'days') {
      const allowed = new Set(message.form.days.filter((d) => !d.free).map((d) => d.date));
      const chosen = Object.fromEntries(Object.entries(answer.days || {}).filter(([d]) => allowed.has(d)));
      // Why: sent as Ibis, because Ibis gets the message below.
      const saved = await mediatorFor('ibis').send(SetDayTimesCommand, { kidId: this.kidId, days: chosen });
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
      // Why: a key merged meanwhile is saved under the topic it went into (setTopicLevels),
      // so it is looked up the same way.
      const all = await readTopics(this.kidId);
      const rated = message.form.topics
        .map((t) => ({ t, key: canonical(all, t.topic)?.id ?? t.topic }))
        .filter(({ key }) => saved[key])
        .map(({ t, key }) => ({ key, name: t.label ?? t.topic, level: label[saved[key]] }));
      text = 'Stoff: ' + rated.map((t) => `${t.name}${t.name !== t.key ? ` (${t.key})` : ''}: ${t.level}`).join('; ');
      shown = rated.map((t) => `${t.name}: ${t.level}`).join(' · ');
    } else throw new Error('Wrong form.');
    this.add({ from: 'kid', text: shown });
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

  appEvent(text: string): boolean {
    // Why: during a practice it goes into events.jsonl: the next overview reads it, and nothing is lost on a crash.
    if (this.owner === 'practice') return false;
    if (this.talk && this.talk.isOpen && !this.claudeMissing()) {
      this.remember(this.talk, 'app', text);
      this.talk.tell('[app] ' + text);
      this.touch();
      return true;
    }
    return false;
  }

  async startPractice(input: PracticeStart): Promise<string> {
    let subjectId = input.subjectId;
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
    // Why: the scope is never widened by itself: an empty scope is said, and the kid chooses the whole subject.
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
    const all = await readTopics(this.kidId);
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
    // Why: the practice before is saved first: it may have failed with answered tasks only in memory.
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
    }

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
        // Why: a practice widened to the whole subject counts for no goal.
        goalId: input.wholeSubject ? undefined : (step?.goalId ?? goal?.id),
        topicIds: scope,
        mode,
        again: input,
      },
    );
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
    const covers = scopeText(all, goals, { topicIds: scope });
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
      }
      this.changed();
      return;
    }
    this.talk = ep ?? this.startTalk(freshPrompt);
    this.talk.tell(message);
    this.touch();
    this.changed();
  }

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
