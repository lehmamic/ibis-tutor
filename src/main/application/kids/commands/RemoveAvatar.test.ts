import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator, fired } from '../../../../../test/fakes/app.ts';
import { AVATAR_CHOSEN } from '../../../domain/kids/AvatarCollection.ts';
import { RemoveAvatarCommand } from './RemoveAvatar.ts';

const PHOTO = 'data:image/jpeg;base64,AAAA';
const OTHER = 'data:image/png;base64,BBBB';

test('an own picture is removed, the profile picture is not', async () => {
  const w = appMediator();
  w.profiles.get('kim')!.avatar = PHOTO;
  w.avatars.files.set('kim', [
    { id: 'av-2', picture: OTHER, name: 'Foto', source: 'photo', created: '' },
    { id: 'av-1', picture: PHOTO, name: 'Foto', source: 'photo', created: '' },
  ]);
  await assert.rejects(w.mediator.send(RemoveAvatarCommand, { kidId: 'kim', avatarId: 'av-1' }), {
    message: AVATAR_CHOSEN,
  });
  const list = await w.mediator.send(RemoveAvatarCommand, { kidId: 'kim', avatarId: 'av-2' });
  assert.deepEqual(
    list.map((a) => a.id),
    ['av-1'],
  );
  assert.deepEqual(w.avatars.files.get('kim'), list);
  assert.deepEqual(fired(w), []);
});
