import type { MaterialContext } from '../../../shared/contracts/inputs.ts';
import type { Subject } from '../../../shared/views/kids.ts';
import type { Topic } from '../../../shared/views/topics.ts';

export function uploadPlace(
  subjects: Subject[],
  topicOf: (id: string | undefined) => Topic | undefined,
  subjectId?: string,
  topicId?: string,
): { subject: Subject; topic?: Topic; context: MaterialContext } | null {
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) return null;
  const found = topicOf(topicId);
  const topic = found?.subject === subject.id ? found : undefined;
  return {
    subject,
    ...(topic ? { topic } : {}),
    context: { subjectId: subject.id, ...(topic ? { topicId: topic.id } : {}) },
  };
}
