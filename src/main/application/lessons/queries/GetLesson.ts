import { z } from 'zod';

import type { LessonView } from '../../../../shared/views/lessons.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { loadLessonView } from '../lessonView.ts';

const schema = z.object({ kidId, lessonId: requiredText(40) });
type Input = z.output<typeof schema>;

export const GetLessonQuery = defineQuery<LessonView>()('GetLesson', schema);

export class GetLessonQueryHandler implements RequestHandler<Input, LessonView> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle({ kidId, lessonId }: Input): Promise<LessonView> {
    const lesson = (await this.deps.lessons.read(kidId)).ready(lessonId);
    return loadLessonView(this.deps, kidId, lesson);
  }
}
