import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { PracticeSayCommand } from './PracticeSay.ts';

test('Ibis speaks next to the task; an empty message is refused', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(PracticeSayCommand, { text: '  Los geht es!  ' });
  assert.deepEqual(episode.said, ['Los geht es!']);
  await assert.rejects(w.tool(PracticeSayCommand, { text: '   ' }), /text: must not be empty/);
  await assert.rejects(w.tool(PracticeSayCommand, { text: 'x' }, w.talk), /This conversation has ended/);
});
