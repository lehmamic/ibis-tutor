import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { RetryFolderCommand, RetryFolderCommandHandler } from './RetryFolder.ts';

function setup(missing: boolean) {
  const restarts: number[] = [];
  const location = { missing, moving: false };
  const deps = { location, app: { restart: (ms: number) => restarts.push(ms) } } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(RetryFolderCommand, new RetryFolderCommandHandler(deps))],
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
  return { mediator, restarts };
}

test('retrying with a missing data folder restarts the app', async () => {
  const w = setup(true);
  assert.equal(await w.mediator.send(RetryFolderCommand, {}), true);
  assert.deepEqual(w.restarts, [200]);
});

test('retrying does nothing when the data folder is there', async () => {
  const w = setup(false);
  await assert.rejects(w.mediator.send(RetryFolderCommand, {}), { message: 'Der Datenordner ist da.' });
  assert.deepEqual(w.restarts, []);
});
