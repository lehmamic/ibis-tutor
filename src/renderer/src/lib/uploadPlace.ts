// uploadPlace.ts – Where material uploaded from a page goes: the subject of the route, if it is still there, and its
// topic (a merged one: the topic it went into), if that is still in the subject. The Material page uses it, so a
// stale link never sends a subject or topic that is gone (the engine room checks again). Files dropped on
// Ibis have no place: Ibis sorts them itself.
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
