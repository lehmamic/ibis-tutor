// GetLearner.ts – Ibis' tool get_learner: the kid, its subjects, exams soon and the last sessions.
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<object>() });
type Input = z.output<typeof schema>;

export const GetLearnerQuery = defineQuery<object>()('GetLearner', schema);

export class GetLearnerQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    return Promise.resolve(this.deps.ibis.practice(input.token, input.kidId).learner());
  }
}
