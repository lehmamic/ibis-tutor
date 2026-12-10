import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { scopeFor } from '../../topics/scopeFor.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { type DueWord, findSubject, listDueWords } from '../library.ts';

export const listDueWordsArgs = {
  subjectId: z.string(),
  stepId: z.string().optional(),
  topicId: z.string().optional(),
  limit: z.number().int().min(1).max(30).optional(),
};

const schema = z.object({ kidId, token: token.optional(), ...listDueWordsArgs });
type Input = z.output<typeof schema>;

export const ListDueWordsQuery = defineQuery<DueWord[]>()('ListDueWords', schema);

export class ListDueWordsQueryHandler implements RequestHandler<Input, DueWord[]> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, stepId, topicId, limit }: Input): Promise<DueWord[]> {
    const topicIds = await scopeFor(this.deps, kidId, subjectId, { stepId, topicId });
    const [content, book] = await Promise.all([this.deps.record.read(kidId), this.deps.topics.read(kidId)]);
    const subject = findSubject(content, subjectId);
    return listDueWords(content, book.list(), subject.id, this.deps.clock.today(), limit, topicIds);
  }
}
