// DrawAvatar.ts – Claude draws a profile picture from a short description (an SVG, checked before it is used).
import { z } from 'zod';

import type { AvatarAnswer } from '../../../../shared/views/setup.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { text } from '../../schemas.ts';
import type { KidDeps } from '../KidDeps.ts';

const schema = z.object({ description: text(300) });
type Input = z.output<typeof schema>;

export const DrawAvatarCommand = defineCommand<AvatarAnswer>()('DrawAvatar', schema);

export class DrawAvatarCommandHandler implements RequestHandler<Input, AvatarAnswer> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<AvatarAnswer> {
    return this.deps.jobs.drawAvatar(input.description, this.deps.location.home);
  }
}
