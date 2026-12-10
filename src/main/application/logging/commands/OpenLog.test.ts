import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loggingWorld } from '../../../../../test/fakes/logging.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { OpenLogCommand } from './OpenLog.ts';

test('only the parents open the log folder', async () => {
  const w = loggingWorld();
  await assert.rejects(w.mediator.send(OpenLogCommand, {}), { message: PARENTS_NEEDED });
  assert.deepEqual(w.opened, []);
  w.actor.parentsOpen = true;
  await w.mediator.send(OpenLogCommand, {});
  assert.deepEqual(w.opened, ['/logs']);
});
