import { daysBetween, today } from '../../../shared/contracts/dates.ts';
import type { PracticeStart, TutorAction } from '../../../shared/contracts/inputs.ts';
import type { TutorView } from '../../../shared/views/ibis.ts';
import { wordTask } from '../../application/content/pick.ts';
import { FinishPracticeCommand } from '../../application/practice/commands/FinishPractice.ts';
import { SubmitAnswerCommand } from '../../application/practice/commands/SubmitAnswer.ts';
import { scopeText } from '../../application/topics/scopeText.ts';
import type { QuestionPart, Task } from '../../domain/content/types.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Subject } from '../../domain/kids/types.ts';
import { Practice, rightFirstTry } from '../../domain/practice/Practice.ts';
import { repeatStart } from '../../domain/practice/repeatStart.ts';
import { isDue } from '../../domain/progress/flashcards.ts';
import { sameTopic, scopeItems } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import { makeVariant } from '../claude/clean.ts';
import { readTopics } from '../content/topics.ts';
import { eventLog } from '../events/JsonlEventLog.ts';
import * as storage from '../persistence/storage.ts';
import { runningPractices } from '../practice/FileRunningPractices.ts';
import { consoleLogger } from '../system/ConsoleLogger.ts';
import { mediatorFor } from '../system/mediator.ts';
import { Episode } from './Episode.ts';
import { listDueWords, listTasks } from './library.ts';

const plain = (q: QuestionPart[]) => q.map((p) => (typeof p === 'string' ? p : p.big)).join('');
const short = (s: unknown, n: number) =>
  String(s ?? '')
    .trim()
    .slice(0, n);

export type PracticeHooks = {
  onView: (view: TutorView) => void;
  onFinished: (summary: string, right: number, total: number) => void;
};

export type PracticeOptions = {
  stepId?: string;
  goalId?: string;
  topicIds?: string[];
  mode?: 'learn' | 'test';
  again?: PracticeStart;
};
export class PracticeEpisode extends Episode {
  readonly kind = 'practice';
  private readonly practice: Practice;
  private readonly again?: PracticeStart;
  private summary?: string;
  private hooks: PracticeHooks;
  private coach?: { id: number; text: string };
  private kidQuestion?: string;

  constructor(kidId: string, subjectId: string | null, hooks: PracticeHooks, options: PracticeOptions = {}) {
    super(kidId);
    this.hooks = hooks;
    this.again = options.again;
    const topicIds = options.topicIds ?? [];
    this.practice = Practice.withIbis(
      kidId,
      {
        mode: options.mode === 'test' ? 'test' : 'learn',
        subjectId,
        topicIds,
        startedAt: new Date().toISOString(),
        ...(options.stepId ? { stepId: options.stepId } : {}),
        ...(options.goalId ? { goalId: options.goalId } : {}),
      },
      options.again ? { again: options.again } : {},
    );
    // Why: on disk from the start, so an open practice keeps its topic (topics.ts, dropIfEmpty) before the first task.
    runningPractices.register(this.practice, topicIds.length > 0);
  }

  get subjectId(): string | null {
    return this.practice.info.subjectId;
  }
  get stepId(): string | undefined {
    return this.practice.info.stepId;
  }
  get goalId(): string | undefined {
    return this.practice.info.goalId;
  }
  get topicIds(): string[] {
    return this.practice.info.topicIds;
  }
  get mode(): 'learn' | 'test' {
    return this.practice.info.mode === 'test' ? 'test' : 'learn';
  }
  private get tries(): number {
    return this.practice.tries;
  }
  private get startedAt(): string {
    return this.practice.info.startedAt;
  }

  close(): void {
    this.stop();
  }

  async act(action: TutorAction): Promise<void> {
    if (action.type === 'answer') return this.answer(short(action.text, 200));
    if (action.type === 'help') {
      if (this.mode === 'test') return;
      const current = this.practice.current;
      if (current && !this.practice.isOver(current))
        this.tell(`[app] The kid pressed «Hilfe» on task ${current.shownId}.`);
      else this.tell('[app] The kid pressed «Hilfe».');
      return;
    }
    if (action.type === 'message') {
      const text = short(action.text, 300);
      if (!text) return;
      this.kidQuestion = text;
      this.tell('[kid] ' + text);
      this.changed();
      return;
    }
    if (action.type === 'stop') {
      if (this.status === 'done') return;
      // Why: without Claude nobody calls finish_session, so the app saves what is there.
      if (!this.isOpen) {
        await this.finish({ summary: '' });
        return;
      }
      this.tell('[app] The kid wants to stop now. Say goodbye in one sentence and call finish_session.');
    }
  }

  private async answer(text: string): Promise<void> {
    if (!text) return;
    const shownId = this.practice.current?.shownId;
    let r;
    try {
      ({ outcome: r } = await mediatorFor('kid').send(SubmitAnswerCommand, {
        kidId: this.kidId,
        kind: 'ibis',
        text,
        startedAt: this.startedAt,
        shownId,
      }));
    } catch (error) {
      consoleLogger.error(`The answer of ${this.kidId} could not be checked`, error);
      const reason = error instanceof KidError ? ` The app said: "${error.message}"` : '';
      this.tell(
        `[app] The answer "${text}" could not be checked.${reason} Tell the kid in one sentence and ask them to try again.`,
      );
      this.changed();
      return;
    }
    if (!r.counted) {
      if (shownId && r.shownId === shownId && this.practice.current?.shownId !== shownId) {
        this.tell(
          `[app] The answer "${text}" came for task ${shownId}, which is no longer on the screen. It was not counted.`,
        );
        this.changed();
      }
      return;
    }
    if (this.mode === 'test') {
      this.tell(
        `[app] Answer to task ${r.shownId} recorded (${r.ok ? 'right' : 'wrong'}; test mode: no feedback to the kid, show the next task or finish).`,
      );
      this.changed();
      return;
    }
    let note: string;
    if (r.ok) note = 'right';
    else {
      const parts = [r.tag && `mistake: ${r.tag}`, r.hint && `the app showed: "${r.hint}"`].filter(Boolean).join('; ');
      note =
        'wrong' +
        (parts ? ` (${parts})` : '') +
        (r.over ? '. No tries left: the screen shows the solution now.' : '. The task stays open for another try.');
    }
    this.tell(`[app] Answer to task ${r.shownId} (try ${r.attempt} of ${r.tries}): "${text}" → ${note}`);
    // Why: the kid sees right or wrong at once, before Claude says anything.
    this.changed();
  }

  private async subject(): Promise<Subject> {
    if (!this.subjectId) throw new Error('No subject yet. Call choose_subject first.');
    const subjects = await storage.readKidFile(this.kidId, 'subjects.json', []);
    const s = subjects.find((x) => x.id === this.subjectId);
    if (!s) throw new Error('The subject does not exist any more.');
    return s;
  }

  async learner(): Promise<object> {
    const [topics, goals, profile, subjects, appointments, tasks, words, cards, sessions] = await Promise.all([
      readTopics(this.kidId),
      storage.readKidFile(this.kidId, 'goals.json', []),
      storage.readKidFile(this.kidId, 'profile.json', null as never),
      storage.readKidFile(this.kidId, 'subjects.json', []),
      storage.readKidFile(this.kidId, 'appointments.json', []),
      storage.readKidFile(this.kidId, 'tasks.json', []),
      storage.readKidFile(this.kidId, 'words.json', []),
      storage.readKidFile(this.kidId, 'flashcards.json', {}),
      storage.recentSessions(this.kidId, 5),
    ]);
    const now = today();
    return {
      today: now,
      kid: {
        nickname: profile.nickname,
        age: profile.age,
        grade: profile.grade,
        goal: profile.goal,
        maxMinutes: profile.maxMinutes,
      },
      subjects: subjects.map((s) => {
        // Why: this session's subject counts only its scope, as list_tasks and list_due_words show it.
        const mine = <T extends { subject: string; topicId?: string }>(all: T[]) =>
          s.id === this.subjectId
            ? scopeItems(topics, s.id, this.topicIds, all)
            : all.filter((x) => x.subject === s.id);
        const own = mine(words);
        return {
          id: s.id,
          name: s.name,
          level: s.level,
          stumblingBlocks: s.stumblingBlocks,
          tasks: mine(tasks).length,
          words: own.length,
          dueWords: own.filter((w) => isDue(cards[w.id], now, daysBetween)).length,
        };
      }),
      soon: appointments
        .filter((a) => {
          const d = daysBetween(now, a.date);
          return d >= 0 && d <= 28;
        })
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((a) => ({
          type: a.type,
          subject: a.subject,
          title: a.title,
          date: a.date,
          inDays: daysBetween(now, a.date),
        })),
      lastSessions: sessions.map((s) => ({
        date: s.date.slice(0, 10),
        subject: s.subject,
        ...(scopeText(topics, goals, s) ? { practised: scopeText(topics, goals, s) } : {}),
        mode: s.mode,
        right: s.correct,
        of: s.total,
        mistakes: [...new Set(s.tasks.filter((t) => !t.correct && t.tag).map((t) => t.tag))].slice(0, 4),
        summary: s.summary,
      })),
      thisSession: {
        subject: this.subjectId,
        ...(this.topicIds.length
          ? {
              onlyTopics: await this.topicNames(),
              note: 'tasks, words and dueWords of this subject count only these topics',
            }
          : {}),
        tasksShown: this.practice.shownCount,
        finished: this.practice.finished.length,
      },
    };
  }

  async chooseSubject(id: string): Promise<string> {
    const subjects = await storage.readKidFile(this.kidId, 'subjects.json', []);
    if (!subjects.some((s) => s.id === id)) throw new Error('Unknown subject. Use an id from get_learner.');
    if (this.practice.shownCount) throw new Error('The subject is fixed once a task was shown.');
    if (this.topicIds.length && id !== this.subjectId)
      throw new Error('This practice is about certain topics: the subject is fixed.');
    // Why: what was listed belongs to the subject before.
    if (id !== this.subjectId) this.listed.clear();
    this.practice.chooseSubject(id);
    this.changed();
    return 'Subject set: ' + id;
  }

  // Why: what this practice listed stays allowed even when its material is moved or its topic merged meanwhile:
  // Claude may show what it has seen in list_tasks and list_due_words.
  private listed = new Set<string>();

  async listTasks(filter: { topic?: string; level?: number; limit?: number }): Promise<object> {
    const result = (await listTasks(this.kidId, await this.subject(), filter, this.topicIds)) as {
      tasks: { id: string }[];
    };
    for (const t of result.tasks) this.listed.add(t.id);
    return result;
  }

  async dueWords(limit = 10): Promise<object> {
    const due = (await listDueWords(this.kidId, (await this.subject()).id, limit, this.topicIds)) as { id: string }[];
    for (const w of due) this.listed.add(w.id);
    return due;
  }

  private async topicNames(): Promise<string[]> {
    const topics = await readTopics(this.kidId);
    return this.topicIds.map((id) => canonical(topics, id)?.name).filter((n): n is string => !!n);
  }
  private async allowed(subjectId: string): Promise<(x: { id: string; subject: string; topicId?: string }) => boolean> {
    const topics = this.topicIds.length ? await readTopics(this.kidId) : [];
    return (x) =>
      x.subject === subjectId &&
      (this.listed.has(x.id) || !this.topicIds.length || this.topicIds.some((id) => sameTopic(topics, x.topicId, id)));
  }

  async showTask(ref: { taskId?: string; wordId?: string }): Promise<object> {
    const subject = await this.subject();
    let task: Task | undefined;
    const ok = await this.allowed(subject.id);
    if (ref.taskId)
      task = (await storage.readKidFile(this.kidId, 'tasks.json', [])).find((t) => t.id === ref.taskId && ok(t));
    else if (ref.wordId) {
      const word = (await storage.readKidFile(this.kidId, 'words.json', [])).find((w) => w.id === ref.wordId && ok(w));
      if (word) task = wordTask(word);
    }
    if (!task) throw new Error('Not found. Use an id from list_tasks or list_due_words.');
    return this.put(task);
  }

  async showVariant(input: {
    baseTaskId: string;
    question: unknown;
    choices?: string[];
    solutions: string[];
    hint: string;
    explain: string;
    level?: number;
  }): Promise<object> {
    const subject = await this.subject();
    const ok = await this.allowed(subject.id);
    const base = (await storage.readKidFile(this.kidId, 'tasks.json', [])).find(
      (t) => t.id === input.baseTaskId && ok(t),
    );
    if (!base) throw new Error('A variant needs an approved task as its base. Use an id from list_tasks.');
    return this.put(
      { ...makeVariant(base, input), id: base.id + '~v' + (this.practice.shownCount + 1), subject: subject.id },
      base.id,
    );
  }

  private put(task: Task, variantOf?: string): object {
    if (this.status === 'done') throw new Error('The session is finished.');
    const run = this.practice.put(task, variantOf);
    this.changed();
    return {
      shownId: run.shownId,
      onScreen: plain(task.question),
      kind: task.kind,
      choices: task.choices,
      solutions: task.solutions,
      hint: task.hint,
      explain: task.explain,
    };
  }

  say(text: string): string {
    const t = short(text, 500);
    if (!t) throw new Error('Empty message.');
    this.coach = { id: (this.coach?.id ?? 0) + 1, text: t };
    this.changed();
    return 'Shown next to the task (it replaces your last message).';
  }

  showSolution(): string {
    const run = this.practice.reveal();
    this.changed();
    return 'The solution is on the screen: ' + run.task.solutions[0];
  }

  async finish(input: { summary: string; level?: number }): Promise<string> {
    if (this.status === 'done') return 'Already finished.';
    this.summary = short(input.summary, 600) || undefined;
    const done = await mediatorFor('app').send(FinishPracticeCommand, {
      kidId: this.kidId,
      kind: 'ibis',
      summary: this.summary,
      level: input.level,
      startedAt: this.startedAt,
    });
    // Why: no result means a newer practice took its place and finished this one: nothing more to save.
    if (!done) this.practice.finish();
    const runs = this.practice.answered;
    const right = done?.right ?? runs.filter(rightFirstTry).length,
      total = done?.total ?? runs.length;
    this.markDone();
    this.changed();
    this.hooks.onFinished(this.summary || '', right, total);
    return 'Saved. The kid sees the end screen. Stop now.';
  }

  persisted(): Promise<void> {
    return runningPractices.saved(this.kidId, 'ibis');
  }

  // Why: saved after every change, so recoverPractice can save the practice after a crash.
  private persist(): void {
    runningPractices.save(this.practice).catch(() => {});
  }

  async view(): Promise<TutorView> {
    const subjects = await storage.readKidFile(this.kidId, 'subjects.json', []);
    const s = subjects.find((x) => x.id === this.subjectId);
    const runs = this.practice.over;
    const r = this.practice.current;
    const test = this.mode === 'test';
    let task: TutorView['task'];
    if (r) {
      const over = this.practice.isOver(r),
        last = r.attempts[r.attempts.length - 1];
      task = {
        shownId: r.shownId,
        topic: r.task.topic,
        level: r.task.level,
        kind: r.task.kind,
        question: r.task.question,
        choices: r.task.choices,
        graphic: r.task.graphic,
        attempts: r.attempts.length,
        state: !over ? (r.attempts.length ? 'retry' : 'ask') : test ? 'answered' : last?.ok ? 'right' : 'shown',
        appHint: last && !last.ok && !test ? last.hint : undefined,
        // Why: the view never holds the solution of an open task, and none during a test.
        ...(over && !test ? { solution: r.task.solutions[0], explain: r.task.explain } : {}),
      };
    }
    return {
      id: this.id,
      status: this.status,
      subject: s && { id: s.id, name: s.name, color: s.color },
      task,
      results: test && this.status !== 'done' ? runs.map(() => true) : runs.map(rightFirstTry),
      stars: test && this.status !== 'done' ? 0 : this.practice.stars,
      summary: this.summary,
      error: this.error,
      mode: this.mode,
      stepId: this.stepId,
      ...(this.topicIds.length === 1 ? { topicId: this.topicIds[0] } : {}),
      again: repeatStart({
        subjectId: s?.id,
        stepId: this.stepId,
        goalId: this.goalId,
        topicIds: this.topicIds,
        again: this.again,
      }),
      startedAt: this.startedAt,
      coach: this.coach,
      kidQuestion: this.kidQuestion,
      review:
        test && this.status === 'done'
          ? this.practice.finished.map((x) => ({
              question: plain(x.task.question),
              given: x.attempts.at(-1)?.answer ?? '',
              solution: x.task.solutions[0],
              correct: rightFirstTry(x),
            }))
          : undefined,
    };
  }

  protected changed(): void {
    this.persist();
    this.view().then(this.hooks.onView, () => {});
  }
}

export async function recoverPractice(kidId: string): Promise<boolean> {
  const done = await mediatorFor('app').send(FinishPracticeCommand, { kidId, kind: 'ibis', recovered: true });
  if (!done?.total) return false;
  const { info, extra } = done;
  const start = repeatStart({
    subjectId: info.subjectId ?? undefined,
    stepId: info.stepId,
    goalId: info.goalId,
    topicIds: info.topicIds,
    again: extra.again as PracticeStart | undefined,
  });
  await eventLog.tell(kidId, { type: 'PracticeInterrupted', right: done.right, total: done.total, start });
  return true;
}
