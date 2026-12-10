import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { CONVERSATION_ENDED } from '../runningPractice.ts';
import { startIbisPractice } from '../startPractice.ts';

export const startPracticeArgs = {
  stepId: z.string().optional(),
  goalId: z.string().optional(),
  topicId: z.string().optional(),
  subjectId: z.string().optional(),
  mode: z.enum(['learn', 'test']).optional(),
  wholeSubject: z.boolean().optional(),
};

const schema = z.object({ kidId, token, args: z.object(startPracticeArgs) });
type Input = z.output<typeof schema>;

export const StartPracticeFromTalkCommand = defineCommand<string>()('StartPracticeFromTalk', schema, {
  contentLock: () => true,
  profileLock: true,
  ibisNews: true,
});

export class StartPracticeFromTalkCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    // Why: a talk that is ending may not start a practice any more: it would replace the kid's practice.
    if (!this.deps.ibis.talk(token, kidId).isCurrent()) throw new Error(CONVERSATION_ENDED);
    return startIbisPractice(this.deps, kidId, await this.deps.ibis.host(kidId), args);
  }
}
