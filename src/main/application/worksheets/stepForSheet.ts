import type { GoalProps, PlanStepProps } from '../../domain/goals/types.ts';
import { inScope, oneTopic, practiceScope } from '../../domain/topics/scope.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { pickStep } from '../../domain/worksheets/pickStep.ts';
import { type sheetContent, sheetTasksNow, sheetTaskTopics } from '../../domain/worksheets/sheetTopic.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';

type SheetItems = ReturnType<typeof sheetContent>;

export function stepForSheet(
  sheet: WorksheetRecord,
  plan: PlanStepProps[],
  sheets: WorksheetRecord[],
  kid: { topics: TopicProps[]; goals: GoalProps[]; tasks: SheetItems },
): PlanStepProps | undefined {
  const { topics, goals } = kid;
  const taskTopics = sheetTaskTopics(sheet, kid.tasks);
  const sheetTasks = sheetTasksNow(sheet, kid.tasks);
  const taken = new Set(sheets.filter((w) => w.id !== sheet.id && w.stepId).map((w) => w.stepId!));
  const oneTopicSheet = !!oneTopic(topics, taskTopics);
  const candidates = plan.map((step) => {
    const area = practiceScope(
      topics,
      step,
      goals.find((g) => g.id === step.goalId),
    );
    const holdsAll = sheetTasks.every((t) => inScope(topics, area, t, 'task'));
    return { step, scope: area.topicIds, holdsAll, oneTopicSheet };
  });
  return pickStep(sheet, candidates, taken);
}
