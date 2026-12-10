import type { PlanStepProps } from '../goals/types.ts';

export type SheetForStep = { id: string; subject: string; goalId?: string; test: boolean };

export type StepCandidate = {
  step: PlanStepProps;
  scope: readonly string[];
  holdsAll: boolean;
  oneTopicSheet: boolean;
};

export function pickStep(
  sheet: SheetForStep,
  candidates: StepCandidate[],
  takenSteps: ReadonlySet<string>,
): PlanStepProps | undefined {
  const kinds: PlanStepProps['kind'][] = sheet.test ? ['practiceTest'] : ['practice', 'review', 'worksheet'];
  const width = (c: StepCandidate) => c.scope.length || Infinity;
  return candidates
    .filter(
      ({ step: s }) =>
        s.status === 'open' &&
        s.subject === sheet.subject &&
        kinds.includes(s.kind) &&
        !takenSteps.has(s.id) &&
        (!sheet.goalId || s.goalId === sheet.goalId),
    )
    .filter((c) => c.holdsAll)
    .filter((c) => c.scope.length > 0 || !c.oneTopicSheet || sheet.goalId === c.step.goalId)
    .sort((a, b) => width(a) - width(b) || a.step.date.localeCompare(b.step.date))[0]?.step;
}
