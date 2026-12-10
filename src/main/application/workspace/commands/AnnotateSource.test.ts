import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { addMaterial } from '../../../../../test/fakes/topics.ts';
import { AnnotateSourceCommand } from './AnnotateSource.ts';

test('Ibis writes what an approved source is for; material that waits is no source', async () => {
  const w = ibisWorld();
  addMaterial(w.content, 'm-1', 'fr', 'tp-a');
  addMaterial(w.content, 'm-2', 'fr', 'tp-a', 'waiting');
  assert.equal(await w.flat(AnnotateSourceCommand, { materialId: 'm-1', purpose: 'Voci S. 72' }), 'Saved.');
  await assert.rejects(w.flat(AnnotateSourceCommand, { materialId: 'm-2', purpose: 'x' }), /only approved material/);
  assert.deepEqual(w.workspace.sources.of(KID).purposes, { 'm-1': 'Voci S. 72' });
  assert.equal(await w.flat(AnnotateSourceCommand, { materialId: 'm-1', purpose: '' }), 'The line is removed.');
});
