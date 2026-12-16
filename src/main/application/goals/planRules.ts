import { addDays, daysBetween, toDate } from '../../../shared/contracts/dates.ts';
import type { Appointment, Goal, PlanStep, StepKind } from '../../../shared/views/goals.ts';
import { clampStepMinutes, DEFAULT_STEP_MINUTES, STEP_MINUTES } from '../../domain/goals/stepMinutes.ts';
import { DATE } from '../../domain/goals/types.ts';
import { FINAL_PASS_DAYS, finalPassErrors } from './finalPass.ts';
import type { ScopeNeeds } from './scopeNeeds.ts';

export const FOCUS_WORDS = 5;
export const FOCUS_LENGTH = 60;

export const focusWords = (words: readonly string[]): string[] =>
  words
    .map((w) => w.trim().slice(0, FOCUS_LENGTH))
    .filter(Boolean)
    .slice(0, FOCUS_WORDS);

const limitFocus = (text: string | undefined): string[] => focusWords(text ? text.split(/[;,\n]/) : []);

export const MAX_STEPS = 30;

type Rules = { today: string; maxMinutes: number; freeDays: number[]; dayLimits?: Record<string, number> };
const limitOf = (r: Rules, date: string) => Math.min(r.maxMinutes, r.dayLimits?.[date] ?? r.maxMinutes);
const isFree = (date: string, freeDays: number[]) => freeDays.includes(toDate(date).getDay());
const usable = (r: Rules, date: string) => date >= r.today && !isFree(date, r.freeDays) && limitOf(r, date) > 0;
const openMinutes = (steps: readonly PlanStep[], date: string) =>
  steps.filter((s) => s.status === 'open' && s.date === date).reduce((n, s) => n + s.minutes, 0);
const openForStep = (r: Rules, otherSteps: readonly PlanStep[], date: string) =>
  usable(r, date) && limitOf(r, date) - openMinutes(otherSteps, date) >= STEP_MINUTES.min;

export type PlanCheck = Rules & {
  steps: PlanStep[];
  otherSteps: PlanStep[];
  deadline?: string;
  kind?: Goal['kind'];
  keptSteps?: PlanStep[];
};

export function validatePlan(input: PlanCheck): string[] {
  const { today, freeDays, steps, otherSteps, deadline } = input;
  const errors: string[] = [];
  if (steps.length > MAX_STEPS) errors.push(`A goal has at most ${MAX_STEPS} steps.`);
  if (input.kind === 'topic' && steps.some((s) => s.kind === 'finalPass'))
    errors.push('A final pass (finalPass) is only for exams; plan practice or review steps for this goal.');
  for (const s of steps.filter((step) => step.kind === 'lesson' && !step.topicId))
    errors.push(`"${s.title}": a lesson step needs the topicId of its lesson.`);
  if (input.kind === 'exam' && deadline)
    errors.push(
      ...finalPassErrors({
        examDate: deadline,
        today,
        steps: [...steps, ...(input.keptSteps ?? [])],
        usable: (date) => openForStep(input, otherSteps, date),
      }),
    );
  const perDay: Record<string, number> = {};
  for (const s of [...steps, ...otherSteps.filter((o) => o.status === 'open')])
    perDay[s.date] = (perDay[s.date] || 0) + s.minutes;
  for (const s of steps) {
    if (!DATE.test(s.date)) {
      errors.push(`"${s.title}": the date must look like 2026-12-04.`);
      continue;
    }
    if (s.date < today) errors.push(`${s.date} is in the past.`);
    if (deadline && s.date >= deadline) errors.push(`${s.date} is not before the exam on ${deadline}.`);
    if (isFree(s.date, freeDays)) errors.push(`${s.date} is a free day.`);
    else if (limitOf(input, s.date) === 0) errors.push(`${s.date}: the kid has no time that day.`);
    if (!(s.minutes >= STEP_MINUTES.min && s.minutes <= STEP_MINUTES.max))
      errors.push(`"${s.title}": minutes must be between ${STEP_MINUTES.min} and ${STEP_MINUTES.max}.`);
  }
  for (const [date, minutes] of Object.entries(perDay)) {
    const limit = limitOf(input, date);
    if (limit > 0 && minutes > limit && steps.some((s) => s.date === date))
      errors.push(`${date} would have ${minutes} minutes, more than ${limit} minutes that day.`);
  }
  return [...new Set(errors)];
}

// Why these steps: spread the learning out before an exam instead of cramming, and see the whole scope once at the end.
const EXAM_STEPS: [before: number, kind: StepKind, title: string, minutes: number][] = [
  [7, 'practice', 'Üben für die Prüfung', 15],
  [5, 'practice', 'Üben für die Prüfung', 15],
  [4, 'practiceTest', 'Probeprüfung', 20],
];
const FINAL_PASS_TITLE = 'Schlussdurchgang';
const FOLLOW_UP: [kind: StepKind, title: string, minutes: number] = ['review', 'Fehler nochmals', 10];
const TOPIC_OFFSETS = [1, 3, 5, 7];

export type FallbackInput = Rules & { goal: Goal; otherSteps: PlanStep[]; needs?: ScopeNeeds };

export function fallbackSteps(input: FallbackInput): PlanStep[] {
  const { goal, today, freeDays, otherSteps, needs } = input;
  const placed: PlanStep[] = [];
  const used = (date: string) => openMinutes([...otherSteps, ...placed], date);
  const room = (d: string) => limitOf(input, d) - used(d);
  const fits = (date: string, minutes: number) =>
    date >= today && !isFree(date, freeDays) && used(date) + minutes <= limitOf(input, date);
  const lengthOn = (date: string, wish: number) =>
    Math.max(STEP_MINUTES.min, Math.min(wish, input.maxMinutes, STEP_MINUTES.max, room(date)));

  const ordered = needs?.topicOrder.filter((id) => goal.scope.topicIds.includes(id)) ?? [];
  const topics = ordered.length === goal.scope.topicIds.length ? ordered : goal.scope.topicIds;
  let turn = 0;
  const topicFor = (kind: StepKind): string | undefined =>
    topics.length === 1 ? topics[0] : topics.length && kind === 'practice' ? topics[turn++ % topics.length] : undefined;

  function put(date: string, kind: StepKind, title: string, minutes: number): void {
    const topicId = kind === 'finalPass' && topics.length > 1 ? undefined : topicFor(kind);
    placed.push({
      id: `${goal.id}-${placed.length + 1}`,
      goalId: goal.id,
      subject: goal.subject,
      date,
      minutes,
      kind,
      title,
      focus: limitFocus(goal.scope.limit?.text),
      ...(topicId ? { topicId } : {}),
      status: 'open',
    });
  }

  function place(wanted: string, last: string, kind: StepKind, title: string, wish: number): void {
    const order = [wanted];
    for (let d = addDays(wanted, -1); d >= today; d = addDays(d, -1)) order.push(d);
    for (let d = addDays(wanted, 1); d <= last; d = addDays(d, 1)) order.push(d);
    const date = order.find((d) => d <= last && fits(d, lengthOn(d, wish)));
    if (date) put(date, kind, title, lengthOn(date, wish));
  }

  const open = (d: string) => openForStep(input, [...otherSteps, ...placed], d);

  // Why from the latest day backwards: the last part lies one or two days before the exam, the rest on the days before.
  function placeFinalPass(examDate: string): string[] {
    const near = [addDays(examDate, -2), addDays(examDate, -1)].filter(open);
    let start = near[0];
    for (let d = addDays(examDate, -3); !start && d >= today; d = addDays(d, -1)) if (open(d)) start = d;
    if (!start) return [];
    let rest = Math.max(STEP_MINUTES.min, needs?.finalPassMinutes || DEFAULT_STEP_MINUTES);
    let parts = 0;
    for (let d = start; d >= today && parts < FINAL_PASS_DAYS && rest > 0; d = addDays(d, -1)) {
      if (!open(d)) continue;
      const length = lengthOn(d, rest);
      put(d, 'finalPass', FINAL_PASS_TITLE, length);
      rest -= length;
      parts++;
    }
    return placed.filter((s) => s.kind === 'finalPass').map((s) => s.date);
  }

  if (goal.kind === 'exam' && goal.targetDate) {
    const daysLeft = daysBetween(today, goal.targetDate);
    if (daysLeft < 1) return [];
    const last = addDays(goal.targetDate, -1);
    const finalPass = placeFinalPass(goal.targetDate).sort();
    const [firstPart, lastPart] = [finalPass[0], finalPass.at(-1)];
    if (lastPart && lastPart < last && open(last)) {
      const [kind, title, minutes] = FOLLOW_UP;
      put(last, kind, title, lengthOn(last, minutes));
    }
    const beforeFinalPass = firstPart ? addDays(firstPart, -1) : last;
    for (const [before, kind, title, minutes] of EXAM_STEPS.filter(([b]) => b <= Math.min(daysLeft, 30)))
      place(addDays(goal.targetDate, -before), beforeFinalPass, kind, title, minutes);
  } else {
    const last = goal.targetDate ? addDays(goal.targetDate, -1) : addDays(today, 14);
    for (const offset of TOPIC_OFFSETS) place(addDays(today, offset), last, 'practice', 'Üben: ' + goal.title, 15);
  }
  return placed.sort((a, b) => a.date.localeCompare(b.date)).map((s, i) => ({ ...s, id: `${goal.id}-${i + 1}` }));
}

export function homeworkStep(a: Appointment): PlanStep {
  return {
    id: 'hw-' + a.id,
    subject: a.subject,
    date: addDays(a.date, -1),
    minutes: clampStepMinutes(a.minutes),
    kind: 'homework',
    title: a.title,
    focus: [],
    status: 'open',
  };
}
