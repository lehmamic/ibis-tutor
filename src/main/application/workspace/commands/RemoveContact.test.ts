import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { RemoveContactCommand } from './RemoveContact.ts';
import { SaveContactCommand } from './SaveContact.ts';

test('the parents remove a contact', async () => {
  const w = ibisWorld();
  w.actor.parentsOpen = true;
  const { id } = await w.as('kid').send(SaveContactCommand, { kidId: KID, role: 'parents', name: 'Mami' });
  await w.as('kid').send(RemoveContactCommand, { kidId: KID, contactId: id });
  assert.deepEqual(w.workspace.sources.of(KID).contacts, []);
  await assert.rejects(w.as('kid').send(RemoveContactCommand, { kidId: KID, contactId: id }), /gibt es nicht mehr/);
});
