import { schoolWayPhotos, schoolWays } from '../../domain/workspace/schoolWays.ts';
import type { LessonPrompt } from '../abstractions/IAgentWork.ts';
import type { LessonDeps } from './LessonDeps.ts';
import type { LessonPlace } from './lessonPlace.ts';

export async function schoolWaysFor(
  deps: Pick<LessonDeps, 'notes'>,
  kidId: string,
  { subject, topic, topics }: LessonPlace,
): Promise<Pick<LessonPrompt, 'schoolWays' | 'schoolWayPhotos'>> {
  const notes = (await deps.notes.read(kidId)).list();
  const ways = schoolWays(notes, topics, { subjectId: subject.id, topicId: topic.id });
  const photos = schoolWayPhotos(notes, topics, topic.id);
  return {
    ...(ways.length ? { schoolWays: ways } : {}),
    ...(photos.length ? { schoolWayPhotos: photos } : {}),
  };
}
