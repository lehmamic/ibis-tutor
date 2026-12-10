import { z } from 'zod';

import type { Profile } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, optionalText } from '../../schemas.ts';
import { checkAvatar } from '../avatar.ts';
import type { KidDeps } from '../KidDeps.ts';

const PARENTS_FIELDS = ['age', 'grade', 'about', 'maxMinutes'] as const;

const schema = z.object({
  kidId,
  nickname: optionalText(20),
  avatar: z.unknown().optional(),
  age: z.unknown().optional(),
  grade: optionalText(30),
  about: optionalText(200),
  maxMinutes: z.unknown().optional(),
  freeDays: z.unknown().optional(),
});
type Input = z.output<typeof schema>;

export const UpdateProfileCommand = defineCommand<Profile>()('UpdateProfile', schema, {
  profileLock: true,
  // Why the whole change: one parents' field makes it need the parents, so nothing is saved halfway in silence.
  access: (input) => (PARENTS_FIELDS.some((f) => input[f] !== undefined) ? 'parents' : undefined),
});

export class UpdateProfileCommandHandler implements RequestHandler<Input, Profile> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<Profile> {
    const profile = await this.deps.profiles.load(input.kidId);
    const allowEmptyNickname = this.deps.mode.isAdults() && this.deps.mode.isAdultProfile(input.kidId);
    profile.change(
      { ...input, avatar: input.avatar === undefined ? undefined : checkAvatar(input.avatar) },
      { allowEmptyNickname },
    );
    return profile.state;
  }
}
