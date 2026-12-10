import { z } from 'zod';

import { kidIdPrefix, KidProfile } from '../../../domain/kids/KidProfile.ts';
import type { Profile, Subject } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { text } from '../../schemas.ts';
import { checkAvatar } from '../avatar.ts';
import type { KidDeps } from '../KidDeps.ts';
import { SUBJECT_TEMPLATES } from '../subjectTemplates.ts';

const isTemplate = (s: unknown): s is string => typeof s === 'string' && Object.hasOwn(SUBJECT_TEMPLATES, s);

const schema = z.object({
  nickname: text(20),
  avatar: z.unknown().optional(),
  age: z.unknown().optional(),
  grade: text(30),
  about: text(200),
  maxMinutes: z.unknown().optional(),
  subjects: z
    .unknown()
    .optional()
    .transform((v) => (Array.isArray(v) ? v.filter(isTemplate) : [])),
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
    const { state: profile } = KidProfile.create({
      id: this.deps.ids.newId(kidIdPrefix(nickname)),
      created: this.deps.clock.now(),
      nickname,
      avatar: checkAvatar(input.avatar),
      age: input.age,
      grade: input.grade,
      about: input.about,
      maxMinutes: input.maxMinutes,
    });
    const chosen: Subject[] = input.subjects.map((s) => ({
      id: s,
      ...SUBJECT_TEMPLATES[s],
      book: '',
      level: 1,
      stumblingBlocks: [],
      material: 0,
    }));
    await this.deps.profiles.create(profile);
    await this.deps.subjects.create(profile.id, chosen);
    return profile;
  }
}
