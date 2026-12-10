import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddTermCommand } from './AddTerm.ts';
import { CorrectTermCommand } from './CorrectTerm.ts';

test('the parents correct or remove a term, the kid alone cannot', async () => {
  const w = ibisWorld();
  const { id } = await w.flat(AddTermCommand, { subjectId: 'fr', term: 'Begleiter', definition: 'A', evidence: 'B' });
  await assert.rejects(w.as('kid').send(CorrectTermCommand, { kidId: KID, termId: id, remove: true }), /Eltern/);
  w.actor.parentsOpen = true;
  const fixed = await w.as('kid').send(CorrectTermCommand, { kidId: KID, termId: id, term: 'Artikel' });
  assert.equal(fixed?.term, 'Artikel');
  assert.equal(await w.as('kid').send(CorrectTermCommand, { kidId: KID, termId: id, remove: true }), null);
  assert.deepEqual(w.workspace.glossary.of(KID), []);
});
