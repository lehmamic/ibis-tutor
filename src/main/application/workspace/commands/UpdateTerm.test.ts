import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddTermCommand } from './AddTerm.ts';
import { UpdateTermCommand } from './UpdateTerm.ts';

test('Ibis changes only the parts it sends', async () => {
  const w = ibisWorld();
  const { id } = await w.flat(AddTermCommand, { subjectId: 'fr', term: 'Begleiter', definition: 'A', evidence: 'B' });
  const changed = await w.flat(UpdateTermCommand, { termId: id, definition: 'Steht vor dem Nomen.' });
  assert.deepEqual([changed.term, changed.definition, changed.evidence], ['Begleiter', 'Steht vor dem Nomen.', 'B']);
  await assert.rejects(w.flat(UpdateTermCommand, { termId: 'gl-x' }), /Unknown glossary term/);
  assert.equal(w.workspace.glossary.of(KID)[0].definition, 'Steht vor dem Nomen.');
});
