import type { GoalBook } from '../../domain/goals/GoalBook.ts';
import { KidError } from '../../domain/KidError.ts';
import { TOPIC_GONE } from '../../domain/topics/Topic.ts';
import type { TopicBook } from '../../domain/topics/TopicBook.ts';
import type { ITopicContent } from '../abstractions/ITopicContent.ts';
import { leaveTopic } from './leaveTopic.ts';
import { checkTopicId } from './topicId.ts';

export const MATERIAL_GONE = 'Dieses Material gibt es nicht mehr. Lade die Seite neu.';

export async function moveMaterial(
  content: ITopicContent,
  book: TopicBook,
  goals: () => Promise<GoalBook>,
  materialId: string,
  topicId: string,
): Promise<void> {
  const material = await content.material(book.id, materialId);
  if (!material) throw new KidError(MATERIAL_GONE);
  const topic = book.canonical(checkTopicId(topicId));
  if (!topic) throw new KidError(TOPIC_GONE);
  if (material.subjectId !== topic.subject) throw new KidError('Das Thema gehört zu einem anderen Fach.');
  if (material.status === 'running') throw new KidError('Ibis liest dieses Material noch. Versuch es gleich nochmals.');
  // Why retag now: content is no aggregate, so it moves before the unit of work saves the topics.
  await content.retag(book.id, { material: materialId, job: material.jobId }, topic.id);
  // Why only approved: waiting material makes its topic current on approval, as in the inbox.
  if (material.status === 'approved') book.reopen(topic.id);
  book.materialMoved(materialId, topic.id, material.topicId);
  await leaveTopic(content, book, goals, material.topicId, topic.id);
}
