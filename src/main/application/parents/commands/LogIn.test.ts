import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { LogInCommand, LogInCommandHandler } from './LogIn.ts';

function login(correct: string) {
  const state = { open: false };
  const deps = {
    password: { check: async (p: string) => p === correct },
    lock: { unlock: () => (state.open = true) },
  } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(LogInCommand, new LogInCommandHandler(deps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: new FakeActor(),
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
  return { mediator, state };
}

test('the right password opens the parents area', async () => {
  const w = login('secret');
  assert.equal(await w.mediator.send(LogInCommand, { password: 'secret' }), true);
  assert.equal(w.state.open, true);
});

test('a wrong or missing password keeps it closed', async () => {
  const w = login('secret');
  assert.equal(await w.mediator.send(LogInCommand, { password: 'nope' }), false);
  assert.equal(await w.mediator.send(LogInCommand, { password: undefined }), false);
  assert.equal(w.state.open, false);
});
