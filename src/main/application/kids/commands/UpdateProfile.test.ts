// UpdateProfile.test.ts – A profile change through the real behaviors: the parents' fields and the unit of work.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator, fired } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { UpdateProfileCommand } from './UpdateProfile.ts';

test("a profile change with parents' fields needs the parents and saves nothing without them", async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(UpdateProfileCommand, { kidId: 'kim', nickname: 'Kimi', grade: '6' }), {
    message: PARENTS_NEEDED,
  });
  assert.equal(w.profiles.get('kim')!.nickname, 'Kim', 'no half save');
  const changed = await w.mediator.send(UpdateProfileCommand, { kidId: 'kim', nickname: 'Kimi', avatar: '🐢' });
  assert.equal(changed.nickname, 'Kimi');
  assert.deepEqual(
    fired(w),
    [{ type: 'ProfileChanged', nickname: 'Kimi' }],
    'only the changed field, and the picture is no news',
  );
  w.events.written.length = 0;
  await w.mediator.send(UpdateProfileCommand, { kidId: 'kim', avatar: '🦊' });
  assert.deepEqual(fired(w), [], 'nothing Ibis plans with changed');
  w.actor.parentsOpen = true;
  await w.mediator.send(UpdateProfileCommand, { kidId: 'kim', grade: '6', age: 3 });
  assert.equal(w.profiles.get('kim')!.grade, '6');
  assert.equal(w.profiles.get('kim')!.age, 11, 'an age below 6 is ignored');
});

test('a profile change goes through the unit of work: saved, a bad minute value keeps the old one', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  await w.mediator.send(UpdateProfileCommand, { kidId: 'kim', maxMinutes: 'abc' });
  assert.equal(w.profiles.get('kim')!.maxMinutes, 30);
  assert.deepEqual(fired(w), []);
  await w.mediator.send(UpdateProfileCommand, { kidId: 'kim', maxMinutes: 45 });
  assert.equal(w.profiles.get('kim')!.maxMinutes, 45);
  assert.deepEqual(
    fired(w),
    [{ type: 'ProfileChanged', maxMinutes: 45 }],
    "the unit of work writes the profile's event",
  );
  await assert.rejects(w.mediator.send(UpdateProfileCommand, { kidId: 'nobody', nickname: 'X' }), {
    message: 'Kind nicht gefunden',
  });
});

test('the adults may leave their own name empty', async () => {
  const w = appMediator();
  w.mode.adults = true;
  await w.mediator.send(UpdateProfileCommand, { kidId: 'default', nickname: '' });
  await w.mediator.send(UpdateProfileCommand, { kidId: 'kim', nickname: '' });
  assert.equal(w.profiles.get('default')!.nickname, '');
  assert.equal(w.profiles.get('kim')!.nickname, 'Kim');
});
