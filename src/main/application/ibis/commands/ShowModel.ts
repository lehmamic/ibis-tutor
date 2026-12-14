import { z } from 'zod';

import { modelScene } from '../../../domain/representations/modelScene.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const CAPTION_LENGTH = 200;

export const NO_MODEL_NOW = 'A model needs a task on the screen, and a practice test shows none.';

export const showModelArgs = {
  template: z.record(z.string(), z.unknown()),
  values: z.record(z.string(), z.unknown()),
  caption: filledText(CAPTION_LENGTH),
};

const schema = z.object({ kidId, token, args: z.object(showModelArgs) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: the model only changes the panel next to the task; it is not part of the kid's data.
export const ShowModelCommand = defineCommand<string>()('ShowModel', schema, { unitOfWork: false });

export class ShowModelCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis'>;

  constructor(deps: Pick<IbisDeps, 'ibis'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const episode = this.deps.ibis.practice(token, kidId);
    const { template, values, caption } = args;
    const scene = modelScene(template, values);
    if (!episode.showModel({ scene, ...(caption ? { caption } : {}) })) throw new Error(NO_MODEL_NOW);
    return 'The model is on the screen below the question. It stays until the next task.';
  }
}
