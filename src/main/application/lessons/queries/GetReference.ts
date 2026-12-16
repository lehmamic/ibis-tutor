import { z } from 'zod';

import type { ReferenceView } from '../../../../shared/views/lessons.ts';
import { referenceGone } from '../../../domain/lessons/ReferenceBook.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { lessonPlace } from '../lessonPlace.ts';
import { closedDuringMockExam } from '../mockExam.ts';
import { loadReferenceView } from '../referenceView.ts';

const schema = z.object({ kidId, topicId: requiredText(60), version: z.number().int().positive().optional() });
type Input = z.output<typeof schema>;

// Why the parents for a version: the kid reads the current sheet; older versions are the parents' history.
export const GetReferenceQuery = defineQuery<ReferenceView>()('GetReference', schema, {
  access: (input) => (input.version === undefined ? undefined : 'parents'),
});

export class GetReferenceQueryHandler implements RequestHandler<Input, ReferenceView> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle({ kidId, topicId, version }: Input): Promise<ReferenceView> {
    await closedDuringMockExam(this.deps, kidId);
    const place = await lessonPlace(this.deps, kidId, topicId);
    const book = await this.deps.references.read(kidId);
    if (version === undefined) return loadReferenceView(this.deps, kidId, book.ready(place.onTopic));
    const sheet = book.ofTopic(place.onTopic);
    if (!sheet) throw referenceGone();
    return loadReferenceView(this.deps, kidId, sheet, version);
  }
}
