// ListPracticeWords.ts – Ibis' tool list_due_words in a practice: the words due today in its subject and scope.
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ limit?: number }>() });
type Input = z.output<typeof schema>;

export const ListPracticeWordsQuery = defineQuery<object>()('ListPracticeWords', schema);

export class ListPracticeWordsQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    return Promise.resolve(this.deps.ibis.practice(input.token, input.kidId).dueWords(input.args.limit));
  }
}
