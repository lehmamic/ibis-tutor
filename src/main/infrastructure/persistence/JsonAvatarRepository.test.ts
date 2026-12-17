import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-avatars-');
const storage = await import('./storage.ts');
const { JsonAvatarRepository } = await import('./JsonAvatarRepository.ts');

const KID = 'kim-avatars';
const PHOTO = 'data:image/jpeg;base64,AAAA';

test('a kept picture is saved on commit, and the window reads it back', async () => {
  const repo = new JsonAvatarRepository();
  repo.begin(KID);
  (await repo.load(KID)).keep({ picture: PHOTO, name: 'Foto', source: 'photo' }, { id: 'av-1', now: '2026-12-17' });
  await repo.commit(KID);
  repo.end(KID);
  const saved = [{ id: 'av-1', picture: PHOTO, name: 'Foto', source: 'photo', created: '2026-12-17' }];
  assert.deepEqual((await repo.read(KID)).list(), saved);
  assert.deepEqual(await storage.readKidFile(KID, 'avatars.json', []), saved);
});

test('a new kid gets its pictures once, an existing file is never written over', async () => {
  const repo = new JsonAvatarRepository();
  const one = { id: 'av-1', picture: PHOTO, name: 'Foto', source: 'photo' as const, created: '' };
  await repo.create('kim-new', []);
  await assert.rejects(fs.access(path.join(storage.kidFolder('kim-new'), 'avatars.json')));
  await repo.create('kim-new', [one]);
  await repo.create('kim-new', [{ ...one, id: 'av-2', picture: 'data:image/png;base64,BB' }]);
  assert.deepEqual(
    (await repo.read('kim-new')).list().map((a) => a.id),
    ['av-1'],
  );
});

test('a missing or broken file reads as no pictures', async () => {
  const repo = new JsonAvatarRepository();
  assert.deepEqual((await repo.read('kim-none')).list(), []);
  await fs.mkdir(storage.kidFolder('kim-broken'), { recursive: true });
  await fs.writeFile(path.join(storage.kidFolder('kim-broken'), 'avatars.json'), '{ broken');
  assert.deepEqual((await repo.read('kim-broken')).list(), []);
});
