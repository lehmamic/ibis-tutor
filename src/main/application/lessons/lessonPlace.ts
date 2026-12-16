import { isMathSubject } from '../../domain/content/mathContent.ts';
import type { Subject } from '../../domain/kids/types.ts';
import type { Job } from '../../domain/material/types.ts';
import { RuleError } from '../../domain/RuleError.ts';
import { sameTopic } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { approvedSources, type Source } from '../../domain/workspace/sources.ts';
import type { LessonDeps } from './LessonDeps.ts';

export type LessonPlace = {
  subject: Subject;
  topic: TopicProps;
  topics: TopicProps[];
  sources: Source[];
  jobs: Job[];
  references: Job[];
  math: boolean;
  onTopic: (topicId: string | undefined) => boolean;
};

export const NO_SOURCE = new RuleError(
  'Zu diesem Thema gibt es noch kein freigegebenes Material.',
  'The topic has no approved source, and a lesson is built only from approved sources. Report the gap with note_gap or ask for a search with request_source_search.',
);

// Why `inCommand`: a command must see the topic, subject and approval it just made, before they are saved.
export async function lessonPlace(
  deps: LessonDeps,
  kidId: string,
  topicId: string | undefined,
  inCommand = false,
): Promise<LessonPlace> {
  const [book, subjects, files, jobs] = await Promise.all([
    inCommand ? deps.topics.current(kidId) : deps.topics.read(kidId),
    inCommand ? deps.subjects.current(kidId) : deps.subjects.read(kidId),
    deps.materials.list(kidId),
    inCommand ? deps.jobs.loadAll(kidId).then((all) => all.map((j) => j.state)) : deps.jobs.readAll(kidId),
  ]);
  const topics = book.list();
  const topic = canonical(topics, topicId);
  if (!topic)
    throw new RuleError('Dieses Thema gibt es nicht.', `Unknown topic ${topicId}. Use a topic id from get_overview.`);
  const subject = subjects.byId(topic.subject);
  if (!subject) throw new RuleError('Dieses Fach gibt es nicht.', `The topic ${topic.id} has no known subject.`);
  const onTopic = (id: string | undefined) => sameTopic(topics, id, topic.id);
  return {
    subject,
    topic,
    topics,
    sources: approvedSources(files, jobs, topics).filter((s) => s.subject === subject.id && onTopic(s.topicId)),
    jobs: jobs.filter((j) => j.kind === 'lesson' && onTopic(j.topicId)),
    references: jobs.filter((j) => j.kind === 'reference' && onTopic(j.topicId)),
    math: isMathSubject(subject),
    onTopic,
  };
}
