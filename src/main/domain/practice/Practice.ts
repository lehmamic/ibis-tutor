// Practice.ts – One running practice of a kid: the tasks it shows, every try on them, and the rules that decide what
// a try counts for. The same rules for practising alone (Practice page) and with Ibis (Claude picks the tasks):
//  • a choice, a number or a word is checked by checkAnswer; an empty written answer uses no try,
//  • tries per task: alone 2, with Ibis 3, in a practice test 1,
//  • stars: 15 for right on the first try, 8 on the second; «right» means right on the first try,
//  • the mistake tag of a task is its first tagged wrong try, else its topic (it becomes a stumbling block),
//  • alone in mixed: the level goes up after 2 right in a row and down after 2 wrong in a row,
//  • alone with flashcards: a word that was not right comes back once at the end.
// The practice becomes a session (toSession) and raises PracticeFinished when a practice alone is finished.
import { Entity } from '../Entity.ts';
import { checkAnswer, WRITE_SOMETHING } from './checkAnswer.ts';
import type { PracticeFinished } from './events.ts';
import type {
  AnswerOutcome,
  PracticeInfo,
  PracticeMode,
  PracticeSession,
  PracticeState,
  PracticeTask,
  Run,
  SessionTask,
} from './types.ts';

export const MAX_TASKS = 40; // a practice with Ibis never gets longer than this

export const triesFor = (mode: PracticeMode): number => (mode === 'test' ? 1 : mode === 'learn' ? 3 : 2);

// Stars: 15 if right on the first try, 8 on the second.
export const starsFor = (attempt: number): number => (attempt === 1 ? 15 : attempt === 2 ? 8 : 0);

// Difficulty (1–5) adapts: 2 right in a row → harder, 2 wrong in a row → easier.
export function nextDifficulty(level: number, lastTwo: boolean[]): { level: number; up?: boolean; down?: boolean } {
  if (lastTwo.length === 2 && lastTwo.every(Boolean)) return { level: Math.min(5, level + 1), up: level < 5 };
  if (lastTwo.length === 2 && lastTwo.every((x) => !x)) return { level: Math.max(1, level - 1), down: level > 1 };
  return { level };
}

export const isOver = (run: Readonly<Run>, tries: number): boolean =>
  run.revealed || run.attempts.some((a) => a.ok) || run.attempts.length >= tries;
export const rightFirstTry = (run: Readonly<Run>): boolean => run.attempts[0]?.ok === true;
export const starsOf = (run: Readonly<Run>): number => {
  const i = run.attempts.findIndex((a) => a.ok);
  return i < 0 ? 0 : starsFor(i + 1);
};
export const mistakeTag = (run: Readonly<Run>): string | undefined =>
  rightFirstTry(run) ? undefined : run.attempts.find((a) => !a.ok && a.tag)?.tag || run.task.topic;

const SESSION_MODE = { mixed: 'mixed', flashcards: 'flashcards', learn: 'tutor', test: 'practiceTest' } as const;

const isRun = (r: unknown): r is Run => {
  const x = r as Run | null;
  return (
    !!x &&
    typeof x === 'object' &&
    typeof x.shownId === 'string' &&
    !!x.task &&
    Array.isArray(x.task.solutions) &&
    Array.isArray(x.attempts)
  );
};
const isTask = (t: unknown): t is PracticeTask =>
  !!t && typeof t === 'object' && Array.isArray((t as PracticeTask).solutions);

export type SessionExtras = { summary?: string; stepId?: string; goalId?: string; topicId?: string };

export class Practice extends Entity {
  readonly info: PracticeInfo;
  readonly tries: number;
  #finished: Run[];
  #current: Run | null;
  #queue: PracticeTask[];
  #shown: number;
  #level: number | undefined;
  readonly #startLevel: number | undefined;
  readonly #repeated: Set<string>;
  readonly #extra: Record<string, unknown>;
  #done = false;

  private constructor(
    kidId: string,
    info: PracticeInfo,
    state: Partial<PracticeState>,
    extra: Record<string, unknown>,
  ) {
    super(kidId);
    this.info = info;
    this.tries = triesFor(info.mode);
    this.#finished = (state.finished ?? []).filter(isRun);
    this.#current = isRun(state.current) ? state.current : null;
    this.#queue = (state.queue ?? []).filter(isTask);
    this.#shown = state.shown ?? this.#finished.length + (this.#current ? 1 : 0);
    this.#level = typeof state.level === 'number' ? state.level : undefined;
    this.#startLevel = typeof state.startLevel === 'number' ? state.startLevel : this.#level;
    this.#repeated = new Set(Array.isArray(state.repeated) ? state.repeated.filter((x) => typeof x === 'string') : []);
    this.#extra = extra;
  }

  // A practice alone: its tasks are chosen at the start, the first one is on the screen at once.
  static alone(kidId: string, info: Omit<PracticeInfo, 'kind'>, tasks: PracticeTask[], level: number): Practice {
    const practice = new Practice(kidId, { ...info, kind: 'alone' }, { queue: tasks, level, startLevel: level }, {});
    practice.#takeNext();
    return practice;
  }

  // A practice with Ibis: empty, Ibis puts the tasks on the screen one by one (put). extra is kept as it is (again).
  static withIbis(kidId: string, info: Omit<PracticeInfo, 'kind'>, extra: Record<string, unknown> = {}): Practice {
    return new Practice(kidId, { ...info, kind: 'ibis' }, {}, extra);
  }

  // From the file (tutor/alone.json, tutor/current.json). An older file of a practice with Ibis has no kind and
  // keeps one topic as topicId.
  static restore(kidId: string, state: PracticeState): Practice {
    const {
      kind: k,
      mode: m,
      subjectId,
      stepId,
      goalId,
      topicIds,
      topicId,
      startedAt,
      finished: _f,
      current: _c,
      queue: _q,
      shown: _s,
      level: _l,
      startLevel: _sl,
      repeated: _r,
      ...extra
    } = state;
    const kind = k === 'alone' ? 'alone' : 'ibis';
    const modes: PracticeMode[] = kind === 'alone' ? ['mixed', 'flashcards'] : ['learn', 'test'];
    const mode = m && modes.includes(m) ? m : modes[0];
    const info: PracticeInfo = {
      kind,
      mode,
      subjectId: typeof subjectId === 'string' ? subjectId : null,
      ...(typeof stepId === 'string' ? { stepId } : {}),
      ...(typeof goalId === 'string' ? { goalId } : {}),
      topicIds: Array.isArray(topicIds)
        ? topicIds.filter((t) => typeof t === 'string')
        : typeof topicId === 'string'
          ? [topicId]
          : [],
      startedAt: typeof startedAt === 'string' ? startedAt : '',
    };
    return new Practice(kidId, info, state, extra);
  }

  get extra(): Readonly<Record<string, unknown>> {
    return this.#extra;
  }

  get isDone(): boolean {
    return this.#done;
  }

  get current(): Readonly<Run> | null {
    return this.#current;
  }

  get finished(): readonly Readonly<Run>[] {
    return this.#finished;
  }

  get shownCount(): number {
    return this.#shown;
  }

  // Alone: the tasks still to come after the one on the screen.
  get left(): number {
    return this.#queue.length;
  }

  get level(): number | undefined {
    return this.#level;
  }

  // Alone in mixed: the level the subject should get now, when it changed.
  get levelChange(): number | undefined {
    return this.#level !== undefined && this.#level !== this.#startLevel ? this.#level : undefined;
  }

  // Alone: every chosen task was answered to its end.
  get complete(): boolean {
    return (
      this.info.kind === 'alone' &&
      !this.#queue.length &&
      (!this.#current || isOver(this.#current, this.tries)) &&
      this.answered.length > 0
    );
  }

  // The tasks that count: alone the ones that are over, with Ibis also one that was answered and left open.
  get answered(): Run[] {
    const c = this.#current;
    const last = c && (this.info.kind === 'ibis' ? c.attempts.length > 0 : isOver(c, this.tries)) ? [c] : [];
    return [...this.#finished, ...last];
  }

  // The tasks that are over, as the screen shows them (right on the first try?).
  get over(): Run[] {
    const c = this.#current;
    return [...this.#finished, ...(c && isOver(c, this.tries) ? [c] : [])];
  }

  get stars(): number {
    return this.answered.reduce((n, r) => n + starsOf(r), 0);
  }

  isOver(run: Readonly<Run>): boolean {
    return isOver(run, this.tries);
  }

  chooseSubject(subjectId: string): void {
    this.info.subjectId = subjectId;
  }

  answer(given: string): AnswerOutcome {
    const run = this.#current;
    const none = {
      counted: false,
      ok: false,
      attempt: run?.attempts.length ?? 0,
      tries: this.tries,
      shownId: run?.shownId ?? '',
    };
    if (this.#done || !run || isOver(run, this.tries)) return { ...none, over: true };
    if (run.task.kind !== 'choice' && !given.trim()) return { ...none, hint: WRITE_SOMETHING, over: false };
    const result = checkAnswer(run.task, given);
    run.attempts.push({ ...result, answer: given });
    const over = isOver(run, this.tries);
    const outcome: AnswerOutcome = {
      shownId: run.shownId,
      counted: true,
      ...result,
      attempt: run.attempts.length,
      tries: this.tries,
      over,
    };
    if (over && this.info.kind === 'alone') return { ...outcome, ...this.#closeAlone(run) };
    return outcome;
  }

  // Alone: a task is over. A flashcard that was not right comes back once at the end; in mixed the level adapts.
  #closeAlone(run: Run): { levelChange?: 'up' | 'down' } {
    const word = run.task.wordId;
    if (
      this.info.mode === 'flashcards' &&
      !rightFirstTry(run) &&
      word &&
      !this.#repeated.has(word) &&
      !this.#queue.some((t) => t.wordId === word)
    ) {
      this.#repeated.add(word);
      this.#queue.push(run.task);
    }
    if (this.info.mode !== 'mixed' || this.#level === undefined) return {};
    const change = nextDifficulty(this.#level, this.over.slice(-2).map(rightFirstTry));
    this.#level = change.level;
    return change.up ? { levelChange: 'up' } : change.down ? { levelChange: 'down' } : {};
  }

  // Alone: on to the next task, once the one on the screen is over. False when there is none.
  next(): boolean {
    if (this.#done || (this.#current && !isOver(this.#current, this.tries))) return false;
    if (this.#current) this.#finished.push(this.#current);
    this.#current = null;
    return this.#takeNext();
  }

  #takeNext(): boolean {
    const task = this.#queue.shift();
    if (!task) return false;
    this.#current = { shownId: 's' + ++this.#shown, task, attempts: [], revealed: false };
    return true;
  }

  // With Ibis: a task on the screen. An answered task that was left open counts as not right.
  put(task: PracticeTask, variantOf?: string): Readonly<Run> {
    if (this.#done) throw new Error('The session is finished.');
    if (this.#shown >= MAX_TASKS) throw new Error('This session is long enough. Call finish_session.');
    if (this.#current?.attempts.length) this.#finished.push(this.#current);
    this.#current = {
      shownId: 's' + ++this.#shown,
      task,
      ...(variantOf ? { variantOf } : {}),
      attempts: [],
      revealed: false,
    };
    return this.#current;
  }

  // With Ibis: the solution is on the screen, the task is over.
  reveal(): Readonly<Run> {
    if (!this.#current) throw new Error('No task on the screen.');
    this.#current.revealed = true;
    return this.#current;
  }

  // The session it becomes; null when nothing was answered or there is no subject.
  toSession(date: string, extras: SessionExtras = {}): PracticeSession | null {
    const runs = this.answered;
    if (!runs.length || !this.info.subjectId) return null;
    const tasks: SessionTask[] = runs.map((r) => {
      const correct = rightFirstTry(r);
      return {
        topic: r.task.topic,
        level: r.task.level,
        correct,
        attempts: r.attempts.length,
        tag: mistakeTag(r),
        wordId: r.task.wordId,
        taskId: r.task.wordId ? undefined : (r.variantOf ?? r.task.id),
      };
    });
    return {
      subject: this.info.subjectId,
      mode: SESSION_MODE[this.info.mode],
      date,
      total: tasks.length,
      correct: tasks.filter((t) => t.correct).length,
      stars: this.stars,
      tasks,
      ...(extras.summary ? { summary: extras.summary } : {}),
      ...(extras.goalId ? { goalId: extras.goalId } : {}),
      ...(extras.stepId ? { stepId: extras.stepId } : {}),
      ...(extras.topicId ? { topicId: extras.topicId } : {}),
    };
  }

  // The practice is over. A practice alone tells Ibis what came out of it (a practice with Ibis: Ibis was there).
  finish(about?: { subjectName: string; covers: string }): void {
    if (this.#done) return;
    if (this.info.kind === 'ibis') {
      if (this.#current?.attempts.length) this.#finished.push(this.#current);
      this.#current = null;
    }
    this.#done = true;
    const runs = this.answered;
    if (this.info.kind !== 'alone' || !runs.length || !about) return;
    const event: PracticeFinished = {
      type: 'PracticeFinished',
      right: runs.filter(rightFirstTry).length,
      total: runs.length,
      mode: this.info.mode === 'flashcards' ? 'flashcards' : 'mixed',
      subjectName: about.subjectName,
      covers: about.covers,
    };
    this.raise(event);
  }

  toState(): PracticeState {
    const i = this.info;
    return {
      ...this.#extra,
      kind: i.kind,
      mode: i.mode,
      subjectId: i.subjectId,
      ...(i.stepId ? { stepId: i.stepId } : {}),
      ...(i.goalId ? { goalId: i.goalId } : {}),
      ...(i.topicIds.length ? { topicIds: i.topicIds } : {}),
      startedAt: i.startedAt,
      finished: this.#finished,
      current: this.#current,
      ...(i.kind === 'alone'
        ? { queue: this.#queue, level: this.#level, startLevel: this.#startLevel, repeated: [...this.#repeated] }
        : {}),
      shown: this.#shown,
    };
  }
}
