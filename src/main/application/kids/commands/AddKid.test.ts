import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { DEFAULT_AVATAR } from '../../../../shared/views/avatars.ts';
import { MAX_OWN_AVATARS } from '../../../domain/kids/AvatarCollection.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { AddKidCommand } from './AddKid.ts';

test('adding a kid needs the parents and makes the ticked subjects only', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(AddKidCommand, { nickname: 'Lea' }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  const kid = await w.mediator.send(AddKidCommand, {
    nickname: 'Lea Müller',
    subjects: ['fr', 'nope', 3],
    maxMinutes: 500,
  });
  assert.match(kid.id, /^lea-mu-ller-/, 'the same id rule as before');
  assert.equal(kid.maxMinutes, 120);
  assert.deepEqual(
    w.created[0].subjects.map((s) => (s as { id: string }).id),
    ['fr'],
  );
});

test('a new kid gets its id from the id generator, named after the nickname, and its start from the clock', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const lea = await w.mediator.send(AddKidCommand, { nickname: 'Lea' });
  assert.equal(lea.id, 'lea-1');

  assert.equal(lea.created, '2026-12-07T10:00:00.000Z');
  assert.deepEqual([lea.age, lea.maxMinutes, lea.stars, lea.badges], [11, 30, 0, []]);
  assert.equal((await w.mediator.send(AddKidCommand, { nickname: '!!' })).id, 'kid-2');
});

test('a new kid without a nickname or a safe avatar gets the defaults', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const kid = await w.mediator.send(AddKidCommand, { avatar: 'data:text/html,x' });
  assert.deepEqual([kid.nickname, kid.avatar], ['Neues Kind', DEFAULT_AVATAR]);
  assert.equal((await w.mediator.send(AddKidCommand, { nickname: 'Lea', avatar: '🦊' })).avatar, '🦊');
});

test('the pictures made in the dialog are kept with the new kid, unsafe ones are left out', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const kid = await w.mediator.send(AddKidCommand, {
    nickname: 'Lea',
    avatars: [
      { picture: 'data:image/jpeg;base64,AAAA', source: 'photo' },
      { picture: 'data:text/html,x', name: 'Böse' },
      { picture: 'data:image/png;base64,BBBB', name: 'Fuchs', source: 'builder' },
      'broken',
    ],
  });
  assert.deepEqual(
    w.avatars.files.get(kid.id)!.map((a) => [a.name, a.source]),
    [
      ['Foto', 'photo'],
      ['Fuchs', 'builder'],
    ],
    'newest first, as the dialog listed them',
  );
  const plain = await w.mediator.send(AddKidCommand, { nickname: 'Mia' });
  assert.equal(w.avatars.files.get(plain.id), undefined, 'no file without pictures');
});

test('a new kid keeps at most the allowed number of pictures, the newest ones', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const avatars = Array.from({ length: MAX_OWN_AVATARS + 6 }, (_, i) => ({
    picture: `data:image/png;base64,${'A'.repeat(i + 1)}`,
    name: `Bild ${i}`,
  }));
  const kid = await w.mediator.send(AddKidCommand, { nickname: 'Lea', avatars });
  const kept = w.avatars.files.get(kid.id)!;
  assert.equal(kept.length, MAX_OWN_AVATARS);
  assert.equal(kept[0].name, 'Bild 0');
});
