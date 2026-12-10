import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddTermCommand } from './AddTerm.ts';

const term = { subjectId: 'fr', term: 'Begleiter', definition: 'Das Wort vor dem Nomen.', evidence: 'Hat le erklärt.' };

test('Ibis adds a term with evidence; a vocabulary word or an unknown subject is refused', async () => {
  const w = ibisWorld();
  w.content.words.push({ id: 'w-1', subject: 'fr', question: 'die Mutter', answer: 'la mère' });
  const added = await w.flat(AddTermCommand, term);
  assert.deepEqual([added.id.startsWith('gl'), added.subject, added.term], [true, 'fr', 'Begleiter']);
  await assert.rejects(w.flat(AddTermCommand, { ...term, term: 'La mère' }), /Voci are not glossary terms/);
  await assert.rejects(w.flat(AddTermCommand, { ...term, subjectId: 'xx' }), /Unknown subject: xx/);
  await assert.rejects(w.flat(AddTermCommand, { ...term, term: 'Nomen', evidence: '' }), /needs evidence/);
  assert.equal(w.workspace.glossary.of(KID).length, 1);
});
