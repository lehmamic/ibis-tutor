import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { addMaterial } from '../../../../../test/fakes/topics.ts';
import { SetSourcePurposeCommand } from './SetSourcePurpose.ts';

test('the parents set the «wofür» line of a source', async () => {
  const w = ibisWorld();
  addMaterial(w.content, 'm-1', 'fr', 'tp-a');
  const input = { kidId: KID, materialId: 'm-1', purpose: 'Grammatik' };
  await assert.rejects(w.as('kid').send(SetSourcePurposeCommand, input), /Eltern/);
  w.actor.parentsOpen = true;
  assert.equal(await w.as('kid').send(SetSourcePurposeCommand, input), 'Grammatik');
  await assert.rejects(w.as('kid').send(SetSourcePurposeCommand, { ...input, materialId: 'm-9' }), /nicht freigegeben/);
});
