import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { DEFAULT_AVATAR } from '../../../../shared/views/avatars.ts';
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
