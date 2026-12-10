import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { clip } from '../clip.ts';
import { finishIbisPractice } from '../finishIbisPractice.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const finishSessionArgs = { summary: z.string(), level: z.number().int().min(1).max(5).optional() };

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
    await finishIbisPractice(this.deps, kidId, episode, {
      summary: clip(args.summary, 600) || undefined,
      level: args.level,
    });
    return 'Saved. The kid sees the end screen. Stop now.';
  }
}
