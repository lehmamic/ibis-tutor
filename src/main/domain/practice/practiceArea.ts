export type PracticeArea = { stepId: string } | { goalId: string } | { topicId: string };

export type AreaFacts = {
  stepsToday: readonly string[];
  examsWithGaps: readonly string[];
  currentTopics: readonly string[];
  missionTopics: readonly string[];
};

// Why this order: a planned step was decided with the kid, an exam with gaps comes next, then what the kid works on now,
// then what the mission names as success. Without any of them the whole subject stays.
export function chooseArea({
  stepsToday,
  examsWithGaps,
  currentTopics,
  missionTopics,
}: AreaFacts): PracticeArea | undefined {
  if (stepsToday.length) return { stepId: stepsToday[0] };
  if (examsWithGaps.length) return { goalId: examsWithGaps[0] };
  if (currentTopics.length) return { topicId: currentTopics[0] };
  if (missionTopics.length) return { topicId: missionTopics[0] };
  return undefined;
}

export const choseNothing = (ask: { stepId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean }) =>
  !ask.stepId && !ask.goalId && !ask.topicId && !ask.wholeSubject;

export const choseTopicAlone = (ask: { stepId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean }) =>
  !!ask.topicId && !ask.stepId && !ask.goalId && !ask.wholeSubject;
