import type { Task } from '../../domain/content/types.ts';
import type { GoalProps, PlanStepProps } from '../../domain/goals/types.ts';
import { inTopics, oneTopic, practiceScope } from '../../domain/topics/scope.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { pickStep } from '../../domain/worksheets/pickStep.ts';
import { sheetTaskTopics } from '../../domain/worksheets/sheetTopic.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';

export function stepForSheet(
  sheet: WorksheetRecord,
  plan: PlanStepProps[],
  sheets: WorksheetRecord[],
  kid: { topics: TopicProps[]; goals: GoalProps[]; tasks: Task[] },
): PlanStepProps | undefined {
  const { topics, goals } = kid;
  const taskTopics = sheetTaskTopics(sheet, kid.tasks);
  const taken = new Set(sheets.filter((w) => w.id !== sheet.id && w.stepId).map((w) => w.stepId!));
  const oneTopicSheet = !!oneTopic(topics, taskTopics);
  const candidates = plan.map((step) => {
    const scope = practiceScope(
      topics,
      step,
      goals.find((g) => g.id === step.goalId),
    ).topicIds;
    return { step, scope, holdsAll: taskTopics.every((id) => inTopics(topics, scope, id)), oneTopicSheet };
  });
  return pickStep(sheet, candidates, taken);
}
