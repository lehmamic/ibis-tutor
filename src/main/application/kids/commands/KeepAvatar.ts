import { z } from 'zod';

import type { OwnAvatar } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { ownAvatar } from '../avatarSchema.ts';
import type { KidDeps } from '../KidDeps.ts';

const schema = z.object({ kidId, avatar: ownAvatar });
type Input = z.output<typeof schema>;

export const KeepAvatarCommand = defineCommand<OwnAvatar[]>()('KeepAvatar', schema);

type Deps = Pick<KidDeps, 'avatars' | 'clock' | 'ids'>;

export class KeepAvatarCommandHandler implements RequestHandler<Input, OwnAvatar[]> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<OwnAvatar[]> {
    const avatars = await this.deps.avatars.load(input.kidId);
    return avatars.keep(input.avatar, { id: this.deps.ids.newId('av'), now: this.deps.clock.now() });
  }
}
