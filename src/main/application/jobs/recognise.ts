import type { GoalBook } from '../../domain/goals/GoalBook.ts';
import type { JobPlace } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import type { SubjectList } from '../../domain/subjects/SubjectList.ts';
import { cleanName } from '../../domain/topics/Topic.ts';
import type { TopicBook } from '../../domain/topics/TopicBook.ts';

export type Reading = {
  subject?: string;
  suggestedSubject?: string;
  topics?: string[];
  goalId?: string;
  topic?: string;
  suggestedTopic?: string;
};

const MAX_TOPICS = 8;

export function recognise(
  job: Readonly<Job>,
  reading: Reading,
  books: { subjects: SubjectList; goals: GoalBook; topics: TopicBook },
): JobPlace {
  const keepSubject = !!job.chosen && !!(job.subjectId || job.suggestedSubject);
  const keepTopic = keepSubject && job.chosen === 'topic' && !!(job.topicId || job.suggestedTopic);
  const subject = books.subjects.byId(keepSubject ? job.subjectId : reading.subject);
  const topics = (reading.topics ?? []).filter(Boolean).slice(0, MAX_TOPICS);
  const suggestedSubject = reading.suggestedSubject ?? '';
  const place: JobPlace = keepSubject
    ? { subjectId: job.subjectId, subject: job.subject, suggestedSubject: job.suggestedSubject, topics }
    : {
        subjectId: subject?.id ?? '',
        subject: subject?.name ?? '',
        suggestedSubject: !subject && suggestedSubject ? suggestedSubject : undefined,
        topics,
      };
  const goal = books.goals.goal(reading.goalId);
  if (goal?.isActive && (!subject || goal.subject === subject.id)) place.goalId = goal.id;
  if (keepTopic) return { ...place, topicId: job.topicId, suggestedTopic: job.suggestedTopic };
  // Why never a tag: tags are smaller than a topic.
  const name = cleanName(reading.suggestedTopic ?? '');
  const byId = books.topics.canonical(reading.topic);
  const topic =
    (subject && byId?.subject === subject.id ? byId : undefined) ??
    (subject && name ? books.topics.named(subject.id, name) : undefined);
  // Why keep the name: if the topic is gone by the approval, it is made again.
  if (topic) return { ...place, topicId: topic.id, suggestedTopic: topic.name };
  return { ...place, suggestedTopic: name || undefined };
}
