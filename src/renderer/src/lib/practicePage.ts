import type { PracticeStart } from '../../../shared/contracts/inputs.ts';

// Why this order: it must match the start (IbisHost.ts): a step, else a topic (also one topic for a goal), else a goal.
export const practicePage = (start: PracticeStart, subjectId: string): string =>
  'practice/' +
  subjectId +
  (start.stepId ? '/' + start.stepId : start.topicId ? '/' + start.topicId : start.goalId ? '/' + start.goalId : '');
