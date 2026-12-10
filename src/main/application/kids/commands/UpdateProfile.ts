// UpdateProfile.ts – The kid or the parents change a profile. Only the parents may change age, grade, goal and daily
// time: then the whole change needs them (no silent half save). Runs under the profile lock, like the stars of a
// practice. The profile tells Ibis what changed (ProfileChanged).
import { z } from 'zod';

import type { Profile } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, optionalText } from '../../schemas.ts';
import { checkAvatar } from '../avatar.ts';
import type { KidDeps } from '../KidDeps.ts';

const PARENTS_FIELDS = ['age', 'grade', 'goal', 'maxMinutes'] as const;

const schema = z.object({
  kidId,
  nickname: optionalText(20),
  avatar: z.unknown().optional(),
  age: z.unknown().optional(),
  grade: optionalText(30),
  goal: optionalText(60),
  maxMinutes: z.unknown().optional(),
  freeDays: z.unknown().optional(),
});
type Input = z.output<typeof schema>;

export const UpdateProfileCommand = defineCommand<Profile>()('UpdateProfile', schema, {
  profileLock: true,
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
