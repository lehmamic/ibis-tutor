// stepForSheet.ts – A free sheet: which open plan step does it do? The scopes are worked out here with the topic
// helpers (shared/views/topics.ts, practiceScope); the rule that picks the step is the domain's (pickStep).
// kid: what the scopes and the sheet's tasks are read from now (topics, goals, tasks).
import { inScope, oneTopic, practiceScope, sheetTaskTopics, type Topic } from '../../../shared/views/topics.ts';
import type { Task } from '../../domain/content/types.ts';
import type { GoalProps, PlanStepProps } from '../../domain/goals/types.ts';
import { pickStep } from '../../domain/worksheets/pickStep.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';

export function stepForSheet(
  sheet: WorksheetRecord,
  plan: PlanStepProps[],
  sheets: WorksheetRecord[],
  kid: { topics: Topic[]; goals: GoalProps[]; tasks: Task[] },
): PlanStepProps | undefined {
  const { topics, goals } = kid;
  const taskTopics = sheetTaskTopics(sheet, kid.tasks); // the topics its tasks have now, not when it was printed
  const taken = new Set(sheets.filter((w) => w.id !== sheet.id && w.stepId).map((w) => w.stepId!));
  const oneTopicSheet = !!oneTopic(topics, taskTopics);
  const candidates = plan.map((step) => {
    const scope = practiceScope(
      topics,
      step,
      goals.find((g) => g.id === step.goalId),
    );
    return { step, scope, holdsAll: taskTopics.every((id) => inScope(topics, scope, id)), oneTopicSheet };
  });
  return pickStep(sheet, candidates, taken);
}
