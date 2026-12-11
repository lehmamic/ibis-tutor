import { z } from 'zod';

import { DEFAULT_AVATAR } from '../../../shared/views/avatars.ts';
import { safeSvg } from '../../domain/svg.ts';

const SHORT_AVATAR = 16;
const MAX_PICTURE = 400_000;
const PICTURE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const SVG_PREFIX = /^data:image\/svg\+xml(;charset=utf-8)?,/;

function safeAvatar(a: unknown): string {
  if (typeof a !== 'string') return DEFAULT_AVATAR;
  if (a.length <= SHORT_AVATAR && !a.startsWith('data:')) return a;
  if (PICTURE.test(a) && a.length < MAX_PICTURE) return a;
  if (a.startsWith('data:image/svg+xml')) {
    const svg = safeSvg(decodeURIComponent(a.replace(SVG_PREFIX, '')));
    if (svg) return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  return DEFAULT_AVATAR;
}

export const avatar = z
  .unknown()
  .optional()
  .transform((a) => (a === undefined ? undefined : safeAvatar(a)));

export const avatarOrDefault = avatar.transform((a) => a ?? DEFAULT_AVATAR);
