import { z } from 'zod';

import type { LessonListItem } from '../../../../shared/views/lessons.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, token } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { lessonPlace } from '../lessonPlace.ts';

export const listLessonsArgs = { topicId: requiredText(60) };

const schema = z.object({ kidId, token: token.optional(), ...listLessonsArgs });
type Input = z.output<typeof schema>;

export const ListLessonsQuery = defineQuery<LessonListItem[]>()('ListLessons', schema);

export class ListLessonsQueryHandler implements RequestHandler<Input, LessonListItem[]> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle({ kidId, topicId }: Input): Promise<LessonListItem[]> {
    const place = await lessonPlace(this.deps, kidId, topicId);
    const ready: LessonListItem[] = (await this.deps.lessons.read(kidId)).ofTopic(place.onTopic).map((l) => ({
      id: l.id,
      title: l.title,
      objective: l.objective,
      ...(l.focus ? { focus: l.focus } : {}),
      status: 'ready',
      finished: !!l.progress.finished,
      missing: l.missing,
    }));
    const pending: LessonListItem[] = place.jobs.flatMap((job) => {
      if (!job.lesson || (job.status !== 'running' && job.status !== 'waiting')) return [];
      const { request, draft } = job.lesson;
      return [
        {
          id: job.id,
          title: draft?.title ?? job.title,
          objective: request.objective,
          ...(request.focus ? { focus: request.focus } : {}),
          status: job.status === 'running' ? 'writing' : 'waiting',
          finished: false,
          missing: draft?.missing ?? [],
        },
      ];
    });
    return [...ready, ...pending];
  }
}
