// ListDueWords.ts – Flashcard words of a subject due today for Ibis (list_due_words). stepId or topicId: only what
// that step practises, or that topic (scopeFor.ts).
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { scopeFor } from '../../topics/scopeFor.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({
  kidId,
  subjectId: z.string(),
  limit: z.number().int().min(1).max(30).optional(),
  stepId: z.string().optional(),
  topicId: z.string().optional(),
});
type Input = z.output<typeof schema>;

export const ListDueWordsQuery = defineQuery<object>()('ListDueWords', schema);

export class ListDueWordsQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<object> {
    const topicIds = await scopeFor(this.deps, input.kidId, input.subjectId, input);
    return this.deps.library.listDueWords(input.kidId, input.subjectId, input.limit, topicIds);
  }
}
