import type { MaterialContext } from '../../../shared/contracts/inputs.ts';
import type { Subject } from '../../../shared/views/kids.ts';
import { canonicalTopic, type Topic } from '../../../shared/views/topics.ts';

export function uploadPlace(
  subjects: Subject[],
  allTopics: Topic[],
  subjectId?: string,
  topicId?: string,
): { subject: Subject; topic?: Topic; context: MaterialContext } | null {
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) return null;
  const found = canonicalTopic(allTopics, topicId);
  const topic = found?.subject === subject.id ? found : undefined;
  return {
    subject,
    ...(topic ? { topic } : {}),
    context: { subjectId: subject.id, ...(topic ? { topicId: topic.id } : {}) },
  };
}
