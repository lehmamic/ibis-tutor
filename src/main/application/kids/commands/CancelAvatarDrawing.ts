import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { KidDeps } from '../KidDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const CancelAvatarDrawingCommand = defineCommand<true>()('CancelAvatarDrawing', schema);

export class CancelAvatarDrawingCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<true> {
    this.deps.claude.cancelAvatar();
    return true;
  }
}
