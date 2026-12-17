import { Entity } from '../Entity.ts';
import { RuleError } from '../RuleError.ts';
import type { OwnAvatar, OwnAvatarSource } from './types.ts';

export const MAX_OWN_AVATARS = 24;
export const OWN_AVATAR_NAME_LENGTH = 80;
export const DEFAULT_OWN_AVATAR_NAME = 'Mein Bild';
export const OWN_AVATAR_SOURCES = ['drawn', 'photo', 'builder'] as const satisfies readonly OwnAvatarSource[];

export type AvatarFiles = { avatars: OwnAvatar[] };

export type NewOwnAvatar = Pick<OwnAvatar, 'picture' | 'name' | 'source'>;

export type Fresh = { id: string; now: string };

export const AVATARS_FULL = `Du hast schon ${MAX_OWN_AVATARS} eigene Bilder. Lösche zuerst eins.`;
export const AVATAR_CHOSEN =
  'Das ist gerade dein Profilbild. Wähle zuerst ein anderes Bild, dann kannst du es löschen.';

const isOwnAvatar = (a: unknown): a is OwnAvatar =>
  !!a &&
  typeof a === 'object' &&
  typeof (a as OwnAvatar).id === 'string' &&
  typeof (a as OwnAvatar).picture === 'string' &&
  typeof (a as OwnAvatar).name === 'string' &&
  typeof (a as OwnAvatar).created === 'string';

export class AvatarCollection extends Entity {
  #avatars: OwnAvatar[];

  private constructor(kidId: string, avatars: OwnAvatar[]) {
    super(kidId);
    this.#avatars = avatars.map((a) => ({ ...a }));
  }

  static restore(kidId: string, avatars: OwnAvatar[]): AvatarCollection {
    return new AvatarCollection(kidId, Array.isArray(avatars) ? avatars.filter(isOwnAvatar) : []);
  }

  list(): OwnAvatar[] {
    return this.#avatars.map((a) => ({ ...a }));
  }

  toFiles(): AvatarFiles {
    return { avatars: this.list() };
  }

  keep(avatar: NewOwnAvatar, fresh: Fresh): OwnAvatar[] {
    if (this.#avatars.some((a) => a.picture === avatar.picture)) return this.list();
    if (this.#avatars.length >= MAX_OWN_AVATARS)
      throw new RuleError(AVATARS_FULL, `At most ${MAX_OWN_AVATARS} own pictures per kid.`);
    this.#avatars.unshift({ id: fresh.id, ...avatar, created: fresh.now });
    return this.list();
  }

  remove(id: string, chosen: string): OwnAvatar[] {
    const found = this.#avatars.find((a) => a.id === id);
    if (!found) return this.list();
    if (found.picture === chosen) throw new RuleError(AVATAR_CHOSEN, 'This picture is the profile picture.');
    this.#avatars = this.#avatars.filter((a) => a.id !== id);
    return this.list();
  }
}
