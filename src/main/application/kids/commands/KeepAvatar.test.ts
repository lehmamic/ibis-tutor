import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator, fired } from '../../../../../test/fakes/app.ts';
import { AVATARS_FULL, MAX_OWN_AVATARS } from '../../../domain/kids/AvatarCollection.ts';
import { PICTURE_UNSAFE } from '../avatarSchema.ts';
import { KeepAvatarCommand } from './KeepAvatar.ts';

const svg = (n: number) =>
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle r="${n}"/></svg>`);
const PHOTO = 'data:image/jpeg;base64,AAAA';

test('a drawn picture and a photo are kept with the kid, newest first, without the parents and without news for Ibis', async () => {
  const w = appMediator();
  await w.mediator.send(KeepAvatarCommand, {
    kidId: 'kim',
    avatar: { picture: svg(1), name: '  Fuchs   mit Brille ', source: 'drawn' },
  });
  const list = await w.mediator.send(KeepAvatarCommand, { kidId: 'kim', avatar: { picture: PHOTO, source: 'photo' } });
  assert.deepEqual(
    list.map((a) => [a.name, a.source, a.created]),
    [
      ['Foto', 'photo', '2026-12-07T10:00:00.000Z'],
      ['Fuchs mit Brille', 'drawn', '2026-12-07T10:00:00.000Z'],
    ],
  );
  assert.deepEqual(w.avatars.files.get('kim'), list, 'saved through the unit of work');
  assert.deepEqual(fired(w), []);
});

test('an unsafe picture is refused and nothing is saved', async () => {
  const w = appMediator();
  for (const picture of [
    'data:image/svg+xml,' + encodeURIComponent('<svg><script>alert(1)</script></svg>'),
    'data:image/jpeg;base64,' + 'A'.repeat(400_000),
    'data:text/html,x',
    '🦊',
  ])
    await assert.rejects(w.mediator.send(KeepAvatarCommand, { kidId: 'kim', avatar: { picture } }), {
      message: PICTURE_UNSAFE,
    });
  assert.equal(w.avatars.files.get('kim'), undefined);
});

test('a full list says so instead of dropping the oldest picture', async () => {
  const w = appMediator();
  for (let n = 1; n <= MAX_OWN_AVATARS; n++)
    await w.mediator.send(KeepAvatarCommand, { kidId: 'kim', avatar: { picture: svg(n), name: 'Bild' } });
  await assert.rejects(w.mediator.send(KeepAvatarCommand, { kidId: 'kim', avatar: { picture: svg(99) } }), {
    message: AVATARS_FULL,
  });
  assert.equal(w.avatars.files.get('kim')!.length, MAX_OWN_AVATARS);
});
