// pickStep.ts – A free sheet (made without a step): which open plan step does it do? The next open step whose scope
// holds all of its tasks; steps that already have their own sheet do not count. The narrowest scope wins (a step on
// the sheet's one topic before a step over the goal's topics before a step over the whole subject), then the
// earliest date (late steps first). One rule for every sheet: made on the topic page, on the goal card or by Ibis.
// The scopes are worked out outside (application/worksheets/stepForSheet.ts): the domain only decides.
import type { PlanStepProps } from '../goals/types.ts';

export type SheetForStep = { id: string; subject: string; goalId?: string; test: boolean };

// A step with what its scope means for this sheet: scope is the step's topics ([] is the whole subject), holdsAll
// whether every task of the sheet is in it, oneTopicSheet whether the sheet's tasks are all of one topic.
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
  return (
    candidates
      .filter(
        ({ step: s }) =>
          s.status === 'open' &&
          s.subject === sheet.subject &&
          kinds.includes(s.kind) &&
          !takenSteps.has(s.id) &&
          (!sheet.goalId || s.goalId === sheet.goalId),
      )
      .filter((c) => c.holdsAll)
      // A step over the whole subject (its goal has no topics) names no topic: a sheet of one topic does it only when
      // it was made for its goal; a sheet from a topic page does not count for it.
      .filter((c) => c.scope.length > 0 || !c.oneTopicSheet || sheet.goalId === c.step.goalId)
      .sort((a, b) => width(a) - width(b) || a.step.date.localeCompare(b.step.date))[0]?.step
  );
}
