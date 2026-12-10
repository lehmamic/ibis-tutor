import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { SaveContactCommand } from './SaveContact.ts';

test('only the parents enter contacts; an id given changes the contact', async () => {
  const w = ibisWorld();
  const input = { kidId: KID, role: 'teacher', name: 'Frau M.', reach: 'Mitteilungsheft', subjectId: 'fr' };
  await assert.rejects(w.as('kid').send(SaveContactCommand, input), /Eltern/);
  w.actor.parentsOpen = true;
  const saved = await w.as('kid').send(SaveContactCommand, input);
  await w.as('kid').send(SaveContactCommand, { ...input, contactId: saved.id, name: 'Frau Meier' });
  await assert.rejects(w.as('kid').send(SaveContactCommand, { ...input, subjectId: 'xx' }), /Fach gibt es nicht/);
  assert.deepEqual(
    w.workspace.sources.of(KID).contacts.map((c) => [c.name, c.role, c.subject]),
    [['Frau Meier', 'teacher', 'fr']],
  );
});
