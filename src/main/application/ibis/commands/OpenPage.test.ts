import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { OpenPageCommand } from './OpenPage.ts';

test('Ibis opens known pages only, and none during a practice', async () => {
  const w = ibisWorld();
  await assert.rejects(
    w.tool(OpenPageCommand, { page: 'secret' as never }),
    /page: Invalid option: expected one of "today"|"plan"/,
  );
  assert.equal(await w.tool(OpenPageCommand, { page: 'plan', focus: 'g-1' }), 'Opened plan.');
  assert.deepEqual(w.talk.pages, [{ page: 'plan', focus: 'g-1' }]);
  await w.start();
  await assert.rejects(w.tool(OpenPageCommand, { page: 'plan' }, w.talk), /practising/);
});
