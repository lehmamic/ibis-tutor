import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { AddTermCommand } from '../commands/AddTerm.ts';
import { ListGlossaryQuery } from './ListGlossary.ts';

test('the glossary of one subject', async () => {
  const w = ibisWorld();
  await w.flat(AddTermCommand, { subjectId: 'fr', term: 'Begleiter', definition: 'A', evidence: 'B' });
  await w.flat(AddTermCommand, { subjectId: 'ma', term: 'Nenner', definition: 'A', evidence: 'B' });
  assert.deepEqual(
    (await w.flat(ListGlossaryQuery, { subjectId: 'ma' })).map((t) => t.term),
    ['Nenner'],
  );
});
