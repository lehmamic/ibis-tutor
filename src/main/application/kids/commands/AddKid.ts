// AddKid.ts – The parents add a kid: its profile and the subjects they ticked (name and colour only: the
// content comes from uploaded material).
import { z } from 'zod';

import { clampMinutes } from '../../../domain/kids/KidProfile.ts';
import type { Profile, Subject } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { text } from '../../schemas.ts';
import { checkAvatar } from '../avatar.ts';
import type { KidDeps } from '../KidDeps.ts';
import { SUBJECT_TEMPLATES } from '../subjectTemplates.ts';

const schema = z.object({
  nickname: text(20),
  avatar: z.unknown().optional(),
  age: z.unknown().optional(),
  grade: text(30),
  goal: text(60),
  maxMinutes: z.unknown().optional(),
  subjects: z.unknown().optional(),
});
type Input = z.output<typeof schema>;

export const AddKidCommand = defineCommand<Profile>()('AddKid', schema, { access: 'parents' });

export class AddKidCommandHandler implements RequestHandler<Input, Profile> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<Profile> {
    const nickname = input.nickname || 'Neues Kind';
    const id =
      (nickname
        .toLowerCase()
        .normalize('NFD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'kid') +
      '-' +
      Date.now().toString(36);
    const profile: Profile = {
      id,
      nickname,
      avatar: checkAvatar(input.avatar),
      age: Number(input.age) || 11,
      grade: input.grade,
      goal: input.goal,
      maxMinutes: clampMinutes(Number(input.maxMinutes) || 30),
      freeDays: [3, 6],
      stars: 0,
      streak: 0,
      lastDay: null,
      badges: [],
      created: this.deps.clock.now(),
    };
    const ticked = Array.isArray(input.subjects) ? input.subjects : [];
    const chosen: Subject[] = ticked
      .filter((s): s is string => typeof s === 'string' && Object.hasOwn(SUBJECT_TEMPLATES, s))
      .map((s) => ({ id: s, ...SUBJECT_TEMPLATES[s], book: '', level: 1, stumblingBlocks: [], material: 0 }));
    await this.deps.kids.create(profile);
    await this.deps.subjects.create(id, chosen);
    return profile;
  }
}
