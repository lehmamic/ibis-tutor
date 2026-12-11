import { oneTopic } from '../topics/scope.ts';
import { canonical } from '../topics/Topic.ts';

type TopicLike = { id: string; mergedInto?: string };
type TaskRef = { id: string; topicId?: string; materialId?: string; topic?: string; wordId?: string };
type SheetLike = { topicId?: string; tasks: readonly TaskRef[] };

const baseTaskId = (variantOrTaskId: string): string => variantOrTaskId.replace(/~w\d+$/, '');

// Why: a sheet holds copies made at printing; tasks.json is the truth, since moved material takes its tasks along.
export const sheetTasksNow = (sheet: SheetLike, tasks: readonly TaskRef[]): TaskRef[] => {
  const now = new Map(tasks.map((t) => [t.id, t]));
  return sheet.tasks.map((t) => now.get(baseTaskId(t.id)) ?? t);
};

export const sheetTaskTopics = (sheet: SheetLike, tasks: readonly TaskRef[]): (string | undefined)[] =>
  sheetTasksNow(sheet, tasks).map((t) => t.topicId);

export const sheetTopic = <T extends TopicLike>(
  topics: readonly T[],
  sheet: SheetLike,
  tasks: readonly TaskRef[],
): T | undefined => {
  const ids = sheetTaskTopics(sheet, tasks);
  const gone = sheet.tasks.every((t) => !tasks.some((x) => x.id === baseTaskId(t.id)));
  return gone ? canonical(topics, sheet.topicId) : oneTopic(topics, ids);
};
