import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loggingWorld } from '../../../../../test/fakes/logging.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SaveLogCommand } from './SaveLog.ts';

test('the parents save the log into the file they chose', async () => {
  const w = loggingWorld('/Desktop/log.jsonl');
  await assert.rejects(w.mediator.send(SaveLogCommand, {}), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  assert.deepEqual(await w.mediator.send(SaveLogCommand, {}), { saved: true });
  assert.deepEqual(w.exported, ['/Desktop/log.jsonl']);
});

test('cancelling the save dialog writes nothing', async () => {
  const w = loggingWorld(null);
  w.actor.parentsOpen = true;
  assert.deepEqual(await w.mediator.send(SaveLogCommand, {}), { saved: false });
  assert.deepEqual(w.exported, []);
});
