import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, token } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';

export const showLessonArgs = { lessonId: requiredText(40) };

const schema = z.object({ kidId, token, ...showLessonArgs });
type Input = z.output<typeof schema>;

export const ShowLessonCommand = defineCommand<string>()('ShowLesson', schema);

export class ShowLessonCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<LessonDeps, 'lessons' | 'ibis'>;

  constructor(deps: Pick<LessonDeps, 'lessons' | 'ibis'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, lessonId }: Input): Promise<string> {
    const lesson = (await this.deps.lessons.read(kidId)).ready(lessonId);
    if (!this.deps.ibis.talk(token, kidId).openPage('lesson', lesson.id))
      throw new Error('The kid is practising right now. Show the lesson after the practice.');
    return `The lesson «${lesson.title}» is open. The kid works through it on the page; its questions unlock the next part, so never skip or answer them for the kid.`;
  }
}
