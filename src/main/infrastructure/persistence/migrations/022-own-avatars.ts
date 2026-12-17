// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: a picture already in avatars.json is not added again.
// Why the gallery is read from the app: a gallery change later only changes what counts as "own" for a v21 folder.

import fs from 'node:fs/promises';
import path from 'node:path';

import { AVATAR_GALLERY, DEFAULT_AVATAR } from '../../../../shared/views/avatars.ts';
import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);

const svgUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const PHOTO = /^data:image\/(jpeg|png);/;
const MIGRATED_ID = 'av-migrated-1';

const galleryUrls = () =>
  new Set([DEFAULT_AVATAR, ...AVATAR_GALLERY.flatMap(({ avatars }) => avatars.map((a) => svgUrl(a.svg)))]);

async function keepProfilePicture(folder: string, gallery: Set<string>): Promise<boolean> {
  const profile = await readJson<unknown>(path.join(folder, 'profile.json'), null);
  if (!isItem(profile) || typeof profile.avatar !== 'string') return false;
  const picture = profile.avatar;
  if (!picture.startsWith('data:image/') || gallery.has(picture)) return false;
  const file = path.join(folder, 'avatars.json');
  const read = await readJson<unknown>(file, []);
  const avatars = Array.isArray(read) ? read : [];
  if (avatars.some((a) => isItem(a) && a.picture === picture)) return false;
  const photo = PHOTO.test(picture);
  avatars.unshift({
    id: MIGRATED_ID,
    picture,
    name: photo ? 'Foto' : 'Mein Bild',
    source: photo ? 'photo' : 'drawn',
    created: typeof profile.created === 'string' ? profile.created : '',
  });
  await writeJson(file, avatars);
  return true;
}

export const ownAvatars: Migration = {
  version: 22,
  name: 'a profile picture that is not from the gallery (drawn or photo) is kept in avatars.json',
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    const gallery = galleryUrls();
    for (const kid of kids) {
      try {
        if (await keepProfilePicture(path.join(home, 'kids', kid), gallery)) log(`${kid}: profile picture kept`);
      } catch (e) {
        log(`${kid}: profile picture not kept (${e instanceof Error ? e.message : String(e)})`);
      }
    }
  },
};
