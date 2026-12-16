import { z } from 'zod';

import type { GlossaryPageView } from '../../../../shared/views/lessons.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import { glossaryPage } from '../glossaryPage.ts';
import type { LessonDeps } from '../LessonDeps.ts';

const schema = z.object({ kidId, subjectId: requiredText(20) });
type Input = z.output<typeof schema>;

export const GetGlossaryPageQuery = defineQuery<GlossaryPageView>()('GetGlossaryPage', schema);

export class GetGlossaryPageQueryHandler implements RequestHandler<Input, GlossaryPageView> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  handle({ kidId, subjectId }: Input): Promise<GlossaryPageView> {
    return glossaryPage(this.deps, kidId, subjectId);
  }
}
