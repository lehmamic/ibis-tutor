import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loggingWorld } from '../../../../../test/fakes/logging.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { OpenLogViewerCommand } from './OpenLogViewer.ts';

test('only the parents open the log viewer', async () => {
  const w = loggingWorld();
  await assert.rejects(w.mediator.send(OpenLogViewerCommand, {}), { message: PARENTS_NEEDED });
  assert.equal(w.viewerShown(), 0);
  w.actor.parentsOpen = true;
  await w.mediator.send(OpenLogViewerCommand, {});
  assert.equal(w.viewerShown(), 1);
});
