import { z } from 'zod';

import { AvatarCollection } from '../../../domain/kids/AvatarCollection.ts';
import { kidIdPrefix, KidProfile } from '../../../domain/kids/KidProfile.ts';
import type { Profile, Subject } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { text, textOr } from '../../schemas.ts';
import { avatarOrDefault, ownAvatars } from '../avatarSchema.ts';
import type { KidDeps } from '../KidDeps.ts';
import { SUBJECT_TEMPLATES } from '../subjectTemplates.ts';

const isTemplate = (s: unknown): s is string => typeof s === 'string' && Object.hasOwn(SUBJECT_TEMPLATES, s);

const schema = z.object({
  nickname: textOr(20, 'Neues Kind'),
  avatar: avatarOrDefault,
  age: z.unknown().optional(),
  grade: text(30),
  about: text(200),
  maxMinutes: z.unknown().optional(),
  subjects: z
    .unknown()
    .optional()
    .transform((v) => (Array.isArray(v) ? v.filter(isTemplate) : [])),
  avatars: ownAvatars,
});
type Input = z.output<typeof schema>;

export const AddKidCommand = defineCommand<Profile>()('AddKid', schema, { access: 'parents' });

export class AddKidCommandHandler implements RequestHandler<Input, Profile> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<Profile> {
    const { nickname } = input;
    const { state: profile } = KidProfile.create({
      id: this.deps.ids.newId(kidIdPrefix(nickname)),
      created: this.deps.clock.now(),
      nickname,
      avatar: input.avatar,
      age: input.age,
      grade: input.grade,
      about: input.about,
      maxMinutes: input.maxMinutes,
    });
    const chosen: Subject[] = input.subjects.map((s) => ({
      id: s,
      ...SUBJECT_TEMPLATES[s],
      book: '',
      material: 0,
    }));
    await this.deps.profiles.create(profile);
    await this.deps.subjects.create(profile.id, chosen);
    await this.deps.avatars.create(profile.id, this.ownAvatars(profile.id, input.avatars));
    return profile;
  }

  // Why reversed: the dialog sends them newest first, and each kept picture goes on top.
  private ownAvatars(kidId: string, avatars: Input['avatars']) {
    const collection = AvatarCollection.restore(kidId, []);
    for (const a of [...avatars].reverse())
      collection.keep(a, { id: this.deps.ids.newId('av'), now: this.deps.clock.now() });
    return collection.list();
  }
}
