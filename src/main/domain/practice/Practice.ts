import { shuffleChoices } from '../content/shuffleChoices.ts';
import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import type { Listen } from '../languages/types.ts';
import { itemIdOf } from '../methods/itemGroups.ts';
import type { ItemAnswer } from '../methods/LearningStates.ts';
import { answerStars, type Reward } from '../progress/rewards.ts';
import { inLimit, sameTopic } from '../topics/scope.ts';
import {
  type ItemKind,
  LIMIT_KINDS,
  type LimitKind,
  type PracticeScope,
  type ResolvedLimit,
  type ScopeItem,
  type TopicProps,
} from '../topics/types.ts';
import { SESSION_ITEMS_MAX } from './amounts.ts';
import { checkTaskAnswer, unansweredHint } from './checkTaskAnswer.ts';
import type { PracticeFinished, PracticeInterrupted } from './events.ts';
import { labelText } from './mathLabels.ts';
import { type RepeatStart, repeatStart } from './repeatStart.ts';
import type {
  AdultNote,
  AnswerOutcome,
  Diagnosis,
  PracticeInfo,
  PracticeMode,
  PracticeSession,
  PracticeState,
  PracticeTask,
  Run,
  SessionTask,
} from './types.ts';

export const MAX_TASKS = SESSION_ITEMS_MAX;

export const triesFor = (mode: PracticeMode): number => (mode === 'test' ? 1 : mode === 'learn' ? 3 : 2);

export const isOver = (run: Readonly<Run>, tries: number): boolean =>
  run.revealed || run.attempts.some((a) => a.ok) || run.attempts.length >= tries;
export const rightFirstTry = (run: Readonly<Run>): boolean => run.attempts[0]?.ok === true;
export const rightAttempt = (run: Readonly<Run>): number => run.attempts.findIndex((a) => a.ok) + 1;
export const starsOf = (run: Readonly<Run>): number => answerStars(rightAttempt(run));
const diagnosisOf = (run: Readonly<Run>): Diagnosis | undefined => run.attempts.findLast((a) => a.diagnosis)?.diagnosis;
export function mistakeTag(run: Readonly<Run>): string | undefined {
  if (rightFirstTry(run)) return run.attempts[0].tag;
  const diagnosis = diagnosisOf(run);
  return (diagnosis && labelText(diagnosis.label)) || run.attempts.find((a) => !a.ok && a.tag)?.tag || run.task.topic;
}

const itemOf = ({ task, variantOf }: Readonly<Run>): string => itemIdOf(task) ?? variantOf ?? task.id;

const REPEAT_AFTER = 3;

export const MAX_PLAYS_IN_TEST = 3;
export const NOTHING_TO_HEAR = 'Bei dieser Aufgabe gibt es nichts zu hören.';
export const NO_PLAYS_LEFT = 'Im Prüfungsmodus kannst du nur dreimal hören.';

const ISO_UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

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

export type SessionExtras = {
  summary?: string;
  adultNote?: AdultNote;
  stepId?: string;
  goalId?: string;
  topicId?: string;
};

const textsOf = (x: unknown): string[] | undefined =>
  Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : undefined;

// Why a broken limit matches nothing: a practice restored after a crash must never practise more than it was about.
function restoredLimit(raw: unknown): ResolvedLimit {
  const x = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const kinds = textsOf(x.kinds)?.filter((k): k is LimitKind => (LIMIT_KINDS as readonly string[]).includes(k));
  const materialIds = textsOf(x.materialIds);
  const tags = textsOf(x.tags);
  const limit: ResolvedLimit = {
    ...(kinds?.length ? { kinds } : {}),
    ...(materialIds?.length ? { materialIds } : {}),
    ...(tags?.length ? { tags } : {}),
  };
  return Object.keys(limit).length ? limit : { materialIds: [] };
}

export class Practice extends Entity {
  readonly info: PracticeInfo;
  readonly tries: number;
  #finished: Run[];
  #current: Run | null;
  #held: Run | null;
  #queue: PracticeTask[];
  #shown: number;
  readonly #repeated: Set<string>;
  readonly #extra: Record<string, unknown>;
  // Why: what this practice listed stays allowed even when its material is moved or its topic merged meanwhile:
  // Claude may show what it has seen in list_tasks and next_round.
  readonly #listed: Set<string>;
  readonly #random: () => number;
  #done = false;

  private constructor(
    kidId: string,
    info: PracticeInfo,
    state: Partial<PracticeState>,
    extra: Record<string, unknown>,
    random: () => number,
  ) {
    super(kidId);
    this.info = info;
    this.tries = triesFor(info.mode);
    this.#finished = (state.finished ?? []).filter(isRun);
    this.#current = isRun(state.current) ? state.current : null;
    this.#held = isRun(state.held) ? state.held : null;
    this.#queue = (state.queue ?? []).filter(isTask);
    this.#shown = state.shown ?? this.#finished.length + (this.#current ? 1 : 0);
    this.#repeated = new Set(Array.isArray(state.repeated) ? state.repeated.filter((x) => typeof x === 'string') : []);
    this.#extra = extra;
    this.#listed = new Set(Array.isArray(state.listed) ? state.listed.filter((x) => typeof x === 'string') : []);
    this.#random = random;
  }

  static alone(
    kidId: string,
    info: Omit<PracticeInfo, 'kind'>,
    tasks: PracticeTask[],
    random: () => number = Math.random,
  ): Practice {
    const practice = new Practice(kidId, { ...info, kind: 'alone' }, { queue: tasks }, {}, random);
    practice.#takeNext();
    return practice;
  }

  static withIbis(
    kidId: string,
    info: Omit<PracticeInfo, 'kind'>,
    extra: Record<string, unknown> = {},
    random: () => number = Math.random,
  ): Practice {
    return new Practice(kidId, { ...info, kind: 'ibis' }, {}, extra, random);
  }

  // Why: an older file of a practice with Ibis has no kind and keeps one topic as topicId, one of a practice alone
  // holds the level of its subject; both must still read back.
  static restore(kidId: string, state: PracticeState, random: () => number = Math.random): Practice {
    const {
      kind: k,
      mode: m,
      subjectId,
      stepId,
      goalId,
      topicIds,
      limit,
      listening,
      topicId,
      startedAt,
      finished: _f,
      current: _c,
      held: _h,
      queue: _q,
      shown: _s,
      level: _l,
      startLevel: _sl,
      repeated: _r,
      listed: _li,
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
      ...(limit === undefined ? {} : { limit: restoredLimit(limit) }),
      ...(typeof listening === 'boolean' ? { listening } : {}),
      startedAt: typeof startedAt === 'string' ? startedAt : '',
    };
    return new Practice(kidId, info, state, extra, random);
  }

  get scope(): PracticeScope {
    const { topicIds, limit, listening } = this.info;
    return { topicIds, ...(limit ? { limit } : {}), ...(listening === undefined ? {} : { listening }) };
  }

  get extra(): Readonly<Record<string, unknown>> {
    return this.#extra;
  }

  get sessionId(): string | undefined {
    const { startedAt } = this.info;
    return startedAt && ISO_UTC_TIME.test(startedAt) ? `${startedAt}-${this.info.kind}` : undefined;
  }

  get isDone(): boolean {
    return this.#done;
  }

  get current(): Readonly<Run> | null {
    return this.#current;
  }

  get held(): Readonly<Run> | null {
    return this.#held;
  }

  get waitsForKid(): boolean {
    const c = this.#current;
    return (
      !this.#done &&
      this.info.kind === 'ibis' &&
      this.info.mode !== 'test' &&
      !!c &&
      isOver(c, this.tries) &&
      c.attempts.at(-1)?.ok !== true &&
      !c.seen
    );
  }

  get finished(): readonly Readonly<Run>[] {
    return this.#finished;
  }

  get shownCount(): number {
    return this.#shown;
  }

  get left(): number {
    return this.#queue.length;
  }

  get complete(): boolean {
    return (
      this.info.kind === 'alone' &&
      !this.#queue.length &&
      (!this.#current || isOver(this.#current, this.tries)) &&
      this.answered.length > 0
    );
  }

  get answered(): Run[] {
    const c = this.#current;
    const last = c && (this.info.kind === 'ibis' ? c.attempts.length > 0 : isOver(c, this.tries)) ? [c] : [];
    return [...this.#finished, ...last];
  }

  get over(): Run[] {
    const c = this.#current;
    return [...this.#finished, ...(c && isOver(c, this.tries) ? [c] : [])];
  }

  get itemAnswers(): ItemAnswer[] {
    return this.answered.map((run) => ({ itemId: itemOf(run), correct: rightFirstTry(run) }));
  }

  get recentItems(): string[] {
    return [...this.#finished, this.#current, this.#held].filter((run) => run !== null).map(itemOf);
  }

  get reward(): Reward | undefined {
    const reward = this.#extra.reward as Reward | undefined;
    return reward && typeof reward.total === 'number' && Array.isArray(reward.parts) ? reward : undefined;
  }

  rewarded(reward: Reward): void {
    this.#extra.reward = { total: reward.total, parts: reward.parts.map((p) => ({ ...p })) };
  }

  get answerCounts(): { firstTry: number; secondTry: number } {
    const attempts = this.answered.map(rightAttempt);
    return { firstTry: attempts.filter((a) => a === 1).length, secondTry: attempts.filter((a) => a === 2).length };
  }

  get stars(): number {
    return this.answered.reduce((n, r) => n + starsOf(r), 0);
  }

  isOver(run: Readonly<Run>): boolean {
    return isOver(run, this.tries);
  }

  chooseSubject(subjectId: string): void {
    if (this.#shown) throw new Error('The subject is fixed once a task was shown.');
    if (this.info.topicIds.length && subjectId !== this.info.subjectId)
      throw new Error('This practice is about certain topics: the subject is fixed.');
    if (subjectId !== this.info.subjectId) this.#listed.clear();
    this.info.subjectId = subjectId;
  }

  markListed(ids: readonly string[]): void {
    for (const id of ids) this.#listed.add(id);
  }

  hasMet(id: string): boolean {
    return this.#listed.has(id) || this.recentItems.includes(id);
  }

  allows(item: ScopeItem & { id: string; subject: string }, kind: ItemKind, topics: readonly TopicProps[]): boolean {
    const { subjectId, topicIds, limit } = this.info;
    return (
      item.subject === subjectId &&
      (this.#listed.has(item.id) ||
        ((!topicIds.length || topicIds.some((id) => sameTopic(topics, item.topicId, id))) &&
          inLimit(limit, item, kind)))
    );
  }

  get playsLeft(): number | undefined {
    return this.info.mode === 'test' ? Math.max(0, MAX_PLAYS_IN_TEST - (this.#current?.plays ?? 0)) : undefined;
  }

  hear(shownId?: string): Listen {
    const run = this.#current;
    if (this.#done || !run?.task.listen || (shownId && run.shownId !== shownId)) throw new KidError(NOTHING_TO_HEAR);
    if (this.playsLeft === 0) throw new KidError(NO_PLAYS_LEFT);
    run.plays = (run.plays ?? 0) + 1;
    return run.task.listen;
  }

  // Why only after the last question of a text: until then its words would answer the next one.
  get transcript(): Listen | undefined {
    const run = this.#current;
    const listen = run && isOver(run, this.tries) ? run.task.listen : undefined;
    if (!listen?.textId || !run) return listen;
    const sameText = (t: PracticeTask) => t.listen?.textId === listen.textId;
    if (this.info.kind === 'alone') return this.#queue.some(sameText) ? undefined : listen;
    const asked = new Set([...this.#finished, run].filter((r) => sameText(r.task)).map(itemOf));
    return asked.size >= (listen.questions ?? 1) ? listen : undefined;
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
    const unanswered = unansweredHint(run.task, given);
    if (unanswered !== null) return { ...none, hint: unanswered, over: false };
    const result = checkTaskAnswer(run.task, given);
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
    if (over && this.info.kind === 'alone') this.#repeatMissed(run);
    return outcome;
  }

  #repeatMissed(run: Run): void {
    const item = itemOf(run);
    if (rightFirstTry(run) || this.#repeated.has(item)) return;
    this.#repeated.add(item);
    this.#queue.splice(REPEAT_AFTER, 0, run.task);
  }

  next(): boolean {
    if (this.#done || (this.#current && !isOver(this.#current, this.tries))) return false;
    if (this.#current) this.#finished.push(this.#current);
    this.#current = null;
    return this.#takeNext();
  }

  #takeNext(): boolean {
    const task = this.#queue.shift();
    if (!task) return false;
    this.#current = {
      shownId: 's' + ++this.#shown,
      task: shuffleChoices(task, this.#random),
      attempts: [],
      revealed: false,
    };
    return true;
  }

  put(task: PracticeTask, variantOf?: string): Readonly<Run> {
    if (this.#done) throw new Error('The session is finished.');
    if (this.#shown >= MAX_TASKS) throw new Error('This session is long enough. Call finish_session.');
    const run: Run = {
      shownId: 's' + ++this.#shown,
      task: shuffleChoices(task, this.#random),
      ...(variantOf ? { variantOf } : {}),
      attempts: [],
      revealed: false,
    };
    if (this.waitsForKid) this.#held = run;
    else this.#replaceCurrent(run);
    return run;
  }

  moveOn(): Readonly<Run> | null {
    if (!this.waitsForKid) return null;
    this.#current!.seen = true;
    const held = this.#held;
    if (!held) return null;
    this.#held = null;
    this.#replaceCurrent(held);
    return held;
  }

  #replaceCurrent(run: Run): void {
    if (this.#current?.attempts.length) this.#finished.push(this.#current);
    this.#current = run;
  }

  reveal(): Readonly<Run> {
    if (!this.#current) throw new Error('No task on the screen.');
    this.#current.revealed = true;
    return this.#current;
  }

  wrongRun(shownId?: string): Readonly<Run> {
    const run = this.#withId(shownId);
    if (!run) throw new Error(shownId ? `Unknown shownId: ${shownId}` : 'No task on the screen.');
    if (!run.attempts.some((a) => !a.ok)) throw new Error('This task has no wrong answer to diagnose.');
    return run;
  }

  diagnose(diagnosis: Diagnosis, shownId?: string): void {
    this.wrongRun(shownId).attempts.findLast((a) => !a.ok)!.diagnosis = diagnosis;
  }

  #withId(shownId: string | undefined): Run | null | undefined {
    if (!shownId || this.#current?.shownId === shownId) return this.#current;
    return this.#finished.find((r) => r.shownId === shownId);
  }

  toSession(date: string, extras: SessionExtras = {}): PracticeSession | null {
    const runs = this.answered;
    if (!runs.length || !this.info.subjectId) return null;
    const tasks: SessionTask[] = runs.map((r) => {
      const correct = rightFirstTry(r);
      const diagnosis = diagnosisOf(r);
      return {
        topic: r.task.topic,
        level: r.task.level,
        correct,
        attempts: r.attempts.length,
        tag: mistakeTag(r),
        wordId: r.task.wordId,
        ...(r.task.direction ? { direction: r.task.direction } : {}),
        taskId: r.task.wordId ? undefined : (r.variantOf ?? r.task.id),
        ...(diagnosis ? { diagnosis } : {}),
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
      ...(extras.adultNote ? { adultNote: extras.adultNote } : {}),
      ...(extras.goalId ? { goalId: extras.goalId } : {}),
      ...(extras.stepId ? { stepId: extras.stepId } : {}),
      ...(extras.topicId ? { topicId: extras.topicId } : {}),
    };
  }

  finish(about?: { subjectName: string; covers: string }, recovered = false): void {
    if (this.#done) return;
    if (this.info.kind === 'ibis') {
      if (this.#current?.attempts.length) this.#finished.push(this.#current);
      this.#current = null;
      this.#held = null;
    }
    this.#done = true;
    const runs = this.answered;
    if (this.info.kind === 'ibis' && recovered && runs.length) return this.#interrupted(runs);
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

  #interrupted(runs: readonly Readonly<Run>[]): void {
    const i = this.info;
    const event: PracticeInterrupted = {
      type: 'PracticeInterrupted',
      right: runs.filter(rightFirstTry).length,
      total: runs.length,
      start: repeatStart({
        subjectId: i.subjectId ?? undefined,
        stepId: i.stepId,
        goalId: i.goalId,
        topicIds: i.topicIds,
        again: this.#extra.again as RepeatStart | undefined,
      }),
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
      ...(i.limit ? { limit: i.limit } : {}),
      ...(i.listening === undefined ? {} : { listening: i.listening }),
      startedAt: i.startedAt,
      finished: this.#finished,
      current: this.#current,
      ...(this.#held ? { held: this.#held } : {}),
      ...(i.kind === 'alone' ? { queue: this.#queue, repeated: [...this.#repeated] } : {}),
      ...(this.#listed.size ? { listed: [...this.#listed] } : {}),
      shown: this.#shown,
    };
  }
}
