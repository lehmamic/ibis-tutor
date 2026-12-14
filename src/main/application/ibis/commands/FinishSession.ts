import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { clip, kidId, token } from '../../schemas.ts';
import { finishIbisPractice } from '../finishIbisPractice.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const SUMMARY_LENGTH = 600;

export const finishSessionArgs = {
  summary: z
    .string()
    .transform((s) => clip(s, SUMMARY_LENGTH))
    .meta({ type: 'string', maxLength: SUMMARY_LENGTH }),
};

const schema = z.object({ kidId, token, args: z.object(finishSessionArgs) });
type Input = z.output<typeof schema>;

export const FinishSessionCommand = defineCommand<string>()('FinishSession', schema, {
  contentLock: () => true,
  profileLock: true,
  ibisNews: true,
});

export class FinishSessionCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const episode = this.deps.ibis.practice(token, kidId);
    if (episode.isDone) return 'Already finished.';
    await finishIbisPractice(this.deps, kidId, episode, { summary: args.summary });
    return 'Saved. The kid sees the end screen. Stop now.';
  }
}
