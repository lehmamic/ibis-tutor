import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { learner } from '../learner.ts';
import { peekRunningPractice } from '../runningPractice.ts';

export const getLearnerArgs = {};

const schema = z.object({ kidId, token, args: z.object(getLearnerArgs) });
type Input = z.output<typeof schema>;

export const GetLearnerQuery = defineQuery<object>()('GetLearner', schema);

export class GetLearnerQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token }: Input): Promise<object> {
    const { practice } = await peekRunningPractice(this.deps, token, kidId);
    return learner(this.deps, kidId, practice);
  }
}
