import { z } from 'zod';

import { DEFAULT_AVATAR } from '../../../shared/views/avatars.ts';
import {
  DEFAULT_OWN_AVATAR_NAME,
  MAX_OWN_AVATARS,
  type NewOwnAvatar,
  OWN_AVATAR_NAME_LENGTH,
  OWN_AVATAR_SOURCES,
} from '../../domain/kids/AvatarCollection.ts';
import type { OwnAvatarSource } from '../../domain/kids/types.ts';
import { safeSvg } from '../../domain/svg.ts';
import { forKid } from '../schemas.ts';

const SHORT_AVATAR = 16;
const MAX_PICTURE = 400_000;
const PICTURE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const SVG_PREFIX = /^data:image\/svg\+xml(;charset=utf-8)?,/;

export const PICTURE_UNSAFE = 'Dieses Bild kann Ibis nicht speichern.';

function safePicture(a: unknown): string | undefined {
  if (typeof a !== 'string') return undefined;
  if (PICTURE.test(a) && a.length < MAX_PICTURE) return a;
  if (a.startsWith('data:image/svg+xml')) {
    const svg = safeSvg(decodeURIComponent(a.replace(SVG_PREFIX, '')));
    if (svg) return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  return undefined;
}

function safeAvatar(a: unknown): string {
  if (typeof a === 'string' && a.length <= SHORT_AVATAR && !a.startsWith('data:')) return a;
  return safePicture(a) ?? DEFAULT_AVATAR;
}

export const avatar = z
  .unknown()
  .optional()
  .transform((a) => (a === undefined ? undefined : safeAvatar(a)));

export const avatarOrDefault = avatar.transform((a) => a ?? DEFAULT_AVATAR);

const defaultName = (source: OwnAvatarSource) => (source === 'photo' ? 'Foto' : DEFAULT_OWN_AVATAR_NAME);

export const ownAvatar = z
  .object({
    picture: z.unknown().transform(safePicture),
    name: z.unknown().optional(),
    source: z
      .unknown()
      .optional()
      .transform((s): OwnAvatarSource => OWN_AVATAR_SOURCES.find((x) => x === s) ?? 'drawn'),
  })
  .refine((a) => a.picture !== undefined, forKid(PICTURE_UNSAFE))
  .transform(({ picture, name, source }): NewOwnAvatar => ({
    picture: picture!,
    name:
      (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, OWN_AVATAR_NAME_LENGTH) : '') ||
      defaultName(source),
    source,
  }));

export const ownAvatars = z
  .unknown()
  .optional()
  .transform((list) =>
    (Array.isArray(list) ? list.slice(0, MAX_OWN_AVATARS) : []).flatMap((a) => {
      const parsed = ownAvatar.safeParse(a);
      return parsed.success ? [parsed.data] : [];
    }),
  );
