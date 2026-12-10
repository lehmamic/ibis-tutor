import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loggingWorld } from '../../../../../test/fakes/logging.ts';
import { MarkStartupCommand } from './MarkStartup.ts';

test('the window marks its first paint and its loaded data on the startup timeline, also from the kid', async () => {
  const w = loggingWorld();
  await w.mediator.send(MarkStartupCommand, { mark: 'firstPaint' });
  await w.mediator.send(MarkStartupCommand, { mark: 'dataLoaded' });
  assert.deepEqual(w.startupMarks, ['renderer.firstPaint', 'renderer.dataLoaded']);
});

test('an unknown startup mark from the window is refused', async () => {
  const w = loggingWorld();
  await assert.rejects(w.mediator.send(MarkStartupCommand, { mark: 'whatever' as never }));
  assert.deepEqual(w.startupMarks, []);
});
