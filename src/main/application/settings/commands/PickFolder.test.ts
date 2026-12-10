import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { PickFolderCommand, PickFolderCommandHandler } from './PickFolder.ts';

function setup(picked: string | null, fixed = false) {
  const actor = new FakeActor();
  const checked: string[] = [];
  const location = {
    missing: false,
    moving: false,
    fixed,
    checkTarget: async (folder: string) => {
      checked.push(folder);
      return { path: folder, ibisData: true };
    },
  };
  const deps = { location, app: { pickFolder: async () => picked } } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(PickFolderCommand, new PickFolderCommandHandler(deps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor,
      folder: location,
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
  return { mediator, actor, checked };
}

test('a picked folder is checked, and cancelling the dialog gives nothing', async () => {
  const w = setup('/new');
  w.actor.parentsOpen = true;
  assert.deepEqual(await w.mediator.send(PickFolderCommand, {}), { path: '/new', ibisData: true });
  const cancelled = setup(null);
  cancelled.actor.parentsOpen = true;
  assert.equal(await cancelled.mediator.send(PickFolderCommand, {}), null);
  assert.deepEqual(cancelled.checked, []);
});

test('only the parents pick a folder, and not when IBIS_HOME fixes it', async () => {
  const w = setup('/new');
  await assert.rejects(w.mediator.send(PickFolderCommand, {}), { message: PARENTS_NEEDED });
  const fixed = setup('/new', true);
  fixed.actor.parentsOpen = true;
  await assert.rejects(fixed.mediator.send(PickFolderCommand, {}), {
    message: 'Der Datenordner ist mit IBIS_HOME fest eingestellt.',
  });
});
