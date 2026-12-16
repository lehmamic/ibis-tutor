import type { ScopeUse } from '../topics/scope.ts';
import type { GoalProps, PlanStepProps } from './types.ts';

type StepState = Pick<PlanStepProps, 'kind' | 'medium' | 'status'>;

// Why not a test, worksheet, final pass or homework: a practice test needs Ibis or paper, a worksheet paper, a final pass
// Ibis with tasks and words of the whole scope, homework is ticked.
const ALONE_KINDS: ReadonlySet<PlanStepProps['kind']> = new Set(['practice', 'review', 'flashcards']);
const NEVER_ON_PAPER: ReadonlySet<PlanStepProps['kind']> = new Set(['flashcards', 'homework', 'finalPass', 'lesson']);
const WITHOUT_TASKS: ReadonlySet<PlanStepProps['kind']> = new Set(['homework', 'lesson']);

export type StepActions = {
  open: boolean;
  onPaper: boolean;
  canPrint: boolean;
  withIbisOrAlone: boolean;
  onlyWithIbis: boolean;
  ways: ScopeUse[];
};

export const practisedAlone = (kind: PlanStepProps['kind']): boolean => ALONE_KINDS.has(kind);

export const isLate = (step: Pick<PlanStepProps, 'status' | 'date'>, today: string): boolean =>
  step.status === 'open' && step.date < today;

export function stepActions(step: StepState): StepActions {
  const open = step.status === 'open';
  const onPaper = step.kind === 'worksheet' || (step.medium === 'paper' && !NEVER_ON_PAPER.has(step.kind));
  const canPrint = open && !onPaper && (step.kind === 'practice' || step.kind === 'review');
  const onScreen: ScopeUse = step.kind === 'flashcards' ? 'flashcards' : 'screen';
  // Why every way the card offers: none may fail on a thin scope without the card saying so.
  const ways: ScopeUse[] = WITHOUT_TASKS.has(step.kind)
    ? []
    : onPaper
      ? ['sheet']
      : step.kind === 'practiceTest'
        ? step.medium === 'screen'
          ? ['screen']
          : ['sheet', 'screen']
        : [onScreen, ...(canPrint ? ['sheet' as const] : [])];
  return {
    open,
    onPaper,
    canPrint,
    withIbisOrAlone: practisedAlone(step.kind) && !onPaper,
    onlyWithIbis: step.kind === 'finalPass',
    ways,
  };
}

export function goalProgress(
  steps: Pick<PlanStepProps, 'goalId' | 'status'>[],
  goalId: string,
): { done: number; total: number } {
  const counted = steps.filter((s) => s.goalId === goalId && s.status !== 'skipped');
  return { done: counted.filter((s) => s.status === 'done').length, total: counted.length };
}

export type NextExam = { goalId: string; title: string; date: string };

export function nextExam(
  goals: Pick<GoalProps, 'id' | 'title' | 'kind' | 'status' | 'targetDate'>[],
  today: string,
  fits: (goal: Pick<GoalProps, 'id' | 'kind'>) => boolean = () => true,
): NextExam | undefined {
  const next = goals
    .filter((g) => g.status === 'active' && !!g.targetDate && g.targetDate >= today && fits(g))
    .sort((a, b) => a.targetDate!.localeCompare(b.targetDate!))[0];
  return next && { goalId: next.id, title: next.title, date: next.targetDate! };
}
