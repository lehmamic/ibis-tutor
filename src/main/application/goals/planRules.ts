import { addDays, daysBetween, toDate } from '../../../shared/contracts/dates.ts';
import type { Appointment, Goal, PlanStep, StepKind } from '../../../shared/views/goals.ts';
import { clampStepMinutes, STEP_MINUTES } from '../../domain/goals/stepMinutes.ts';
import { DATE } from '../../domain/goals/types.ts';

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

export function validatePlan(
  input: Rules & { steps: PlanStep[]; otherSteps: PlanStep[]; deadline?: string },
): string[] {
  const { today, freeDays, steps, otherSteps, deadline } = input;
  const errors: string[] = [];
  if (steps.length > MAX_STEPS) errors.push(`A goal has at most ${MAX_STEPS} steps.`);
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

// Why these steps: spread the learning out before an exam instead of cramming.
const EXAM_STEPS: [before: number, kind: StepKind, title: string, minutes: number][] = [
  [7, 'practice', 'Üben für die Prüfung', 15],
  [5, 'practice', 'Üben für die Prüfung', 15],
  [3, 'practice', 'Üben für die Prüfung', 15],
  [2, 'practiceTest', 'Probeprüfung', 20],
  [1, 'review', 'Kurz wiederholen', 10],
];
const TOPIC_OFFSETS = [1, 3, 5, 7];

export function fallbackSteps(input: Rules & { goal: Goal; otherSteps: PlanStep[] }): PlanStep[] {
  const { goal, today, freeDays, otherSteps } = input;
  const placed: PlanStep[] = [];
  const used = (date: string) =>
    [...otherSteps.filter((s) => s.status === 'open'), ...placed]
      .filter((s) => s.date === date)
      .reduce((n, s) => n + s.minutes, 0);
  const fits = (date: string, minutes: number) =>
    date >= today && !isFree(date, freeDays) && used(date) + minutes <= limitOf(input, date);

  const topics = goal.scope.topicIds;
  let turn = 0;
  const topicFor = (kind: StepKind): string | undefined =>
    topics.length === 1 ? topics[0] : topics.length && kind === 'practice' ? topics[turn++ % topics.length] : undefined;

  function place(wanted: string, last: string, kind: StepKind, title: string, wish: number): void {
    const room = (d: string) => limitOf(input, d) - used(d);
    const minutes = Math.max(STEP_MINUTES.min, Math.min(wish, input.maxMinutes));
    const order = [wanted];
    for (let d = addDays(wanted, -1); d >= today; d = addDays(d, -1)) order.push(d);
    for (let d = addDays(wanted, 1); d <= last; d = addDays(d, 1)) order.push(d);
    const date = order.find((d) => d <= last && fits(d, Math.max(STEP_MINUTES.min, Math.min(minutes, room(d)))));
    if (!date) return;
    const length = Math.max(STEP_MINUTES.min, Math.min(minutes, room(date)));
    const topicId = topicFor(kind);
    placed.push({
      id: `${goal.id}-${placed.length + 1}`,
      goalId: goal.id,
      subject: goal.subject,
      date,
      minutes: length,
      kind,
      title,
      focus: limitFocus(goal.scope.limit?.text),
      ...(topicId ? { topicId } : {}),
      status: 'open',
    });
  }

  if (goal.kind === 'exam' && goal.targetDate) {
    const daysLeft = daysBetween(today, goal.targetDate);
    if (daysLeft < 1) return [];
    const last = addDays(goal.targetDate, -1);
    for (const [before, kind, title, minutes] of EXAM_STEPS.filter(([b]) => b <= Math.min(daysLeft, 30)))
      place(addDays(goal.targetDate, -before), last, kind, title, minutes);
  } else {
    const last = goal.targetDate ? addDays(goal.targetDate, -1) : addDays(today, 14);
    for (const offset of TOPIC_OFFSETS) place(addDays(today, offset), last, 'practice', 'Üben: ' + goal.title, 15);
  }
  return placed.sort((a, b) => a.date.localeCompare(b.date));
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
