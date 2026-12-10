import { KidError } from '../../domain/KidError.ts';
import { TOPIC_GONE } from '../../domain/topics/Topic.ts';
import type { TopicBook } from '../../domain/topics/TopicBook.ts';
import { leaveTopic } from './leaveTopic.ts';
import type { TopicDeps } from './TopicDeps.ts';
import { checkTopicId } from './topicId.ts';

export const MATERIAL_GONE = 'Dieses Material gibt es nicht mehr. Lade die Seite neu.';

export async function moveMaterial(
  deps: Pick<TopicDeps, 'goals' | 'content' | 'worksheets' | 'practices' | 'materials' | 'jobs'>,
  book: TopicBook,
  materialId: string,
  topicId: string,
): Promise<void> {
  const kidId = book.id;
  const job = (await deps.materials.load(kidId, materialId))?.job;
  if (!job) throw new KidError(MATERIAL_GONE);
  const topic = book.canonical(checkTopicId(topicId));
  if (!topic) throw new KidError(TOPIC_GONE);
  const { subjectId, status, topicId: fromTopicId } = job.state;
  if (subjectId !== topic.subject) throw new KidError('Das Thema gehört zu einem anderen Fach.');
  if (status === 'running') throw new KidError('Ibis liest dieses Material noch. Versuch es gleich nochmals.');
  if (book.sameAs(topic, fromTopicId)) return;
  (await deps.content.load(kidId)).retag({ material: materialId }, topic.id);
  job.settleTopic(topic.id);
  await deps.jobs.save(job);
  // Why only approved: waiting material makes its topic current on approval, as in the inbox.
  if (status === 'approved') book.reopen(topic.id);
  book.materialMoved(materialId, topic.id, fromTopicId);
  await leaveTopic(deps, book, () => deps.goals.load(kidId), fromTopicId, topic.id);
}
