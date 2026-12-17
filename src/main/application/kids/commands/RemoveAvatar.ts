import { z } from 'zod';

import type { OwnAvatar } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { KidDeps } from '../KidDeps.ts';

const schema = z.object({ kidId, avatarId: requiredText(60) });
type Input = z.output<typeof schema>;

export const RemoveAvatarCommand = defineCommand<OwnAvatar[]>()('RemoveAvatar', schema);

type Deps = Pick<KidDeps, 'avatars' | 'profiles'>;

export class RemoveAvatarCommandHandler implements RequestHandler<Input, OwnAvatar[]> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<OwnAvatar[]> {
    const chosen = (await this.deps.profiles.read(input.kidId)).state.avatar;
    return (await this.deps.avatars.load(input.kidId)).remove(input.avatarId, chosen);
  }
}
