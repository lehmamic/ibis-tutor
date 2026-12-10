import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { UseDefaultFolderCommand, UseDefaultFolderCommandHandler } from './UseDefaultFolder.ts';

function setup(over: { missing?: boolean; lock?: unknown; passwordRight?: boolean }) {
  const restarts: number[] = [];
  const forgotten: boolean[] = [];
  const location = {
    missing: over.missing ?? true,
    moving: false,
    chosenLock: () => over.lock ?? null,
    forgetChosen: async () => {
      forgotten.push(true);
    },
  };
  const deps = {
    location,
    password: { matches: async () => over.passwordRight ?? true },
    app: { restart: (ms: number) => restarts.push(ms) },
  } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(UseDefaultFolderCommand, new UseDefaultFolderCommandHandler(deps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: new FakeActor(),
      folder: location,
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
  return { mediator, restarts, forgotten };
}

test('without a lock the default folder is used at once and the app restarts', async () => {
  const w = setup({});
  assert.equal(await w.mediator.send(UseDefaultFolderCommand, { password: undefined }), true);
  assert.deepEqual(w.forgotten, [true]);
  assert.deepEqual(w.restarts, [200]);
});

test('a locked folder needs the right password, and a folder that is there is refused', async () => {
  const wrong = setup({ lock: 'fp', passwordRight: false });
  await assert.rejects(wrong.mediator.send(UseDefaultFolderCommand, { password: 'x' }), {
    message: 'Falsches Passwort.',
  });
  assert.deepEqual(wrong.forgotten, []);
  const right = setup({ lock: 'fp' });
  await right.mediator.send(UseDefaultFolderCommand, { password: 'secret' });
  assert.deepEqual(right.restarts, [200]);
  const there = setup({ missing: false });
  await assert.rejects(there.mediator.send(UseDefaultFolderCommand, { password: '' }), {
    message: 'Der Datenordner ist da.',
  });
});
