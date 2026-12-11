import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { KidDeps } from '../KidDeps.ts';
import { CancelAvatarDrawingCommand, CancelAvatarDrawingCommandHandler } from './CancelAvatarDrawing.ts';

test('cancelling stops the running avatar drawing', async () => {
  let cancelled = 0;
  const deps = { claude: { cancelAvatar: () => cancelled++ } } as unknown as KidDeps;
  const mediator = createMediator(
    [register(CancelAvatarDrawingCommand, new CancelAvatarDrawingCommandHandler(deps))],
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
  assert.equal(await mediator.send(CancelAvatarDrawingCommand, {}), true);
  assert.equal(cancelled, 1);
});
