import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { addMaterial } from '../../../../../test/fakes/topics.ts';
import { AnnotateSourceCommand } from '../commands/AnnotateSource.ts';
import { NoteGapCommand } from '../commands/NoteGap.ts';
import { ListSourcesQuery } from './ListSources.ts';

test('sources per topic with their «wofür» line, computed and reported gaps', async () => {
  const w = ibisWorld();
  addMaterial(w.content, 'm-1', 'fr', 'tp-a');
  await w.flat(AnnotateSourceCommand, { materialId: 'm-1', purpose: 'Voci' });
  await w.flat(NoteGapCommand, { subjectId: 'fr', text: 'Uhrzeit' });
  const listed = await w.flat(ListSourcesQuery, { subjectId: 'fr' });
  assert.deepEqual(
    listed.topics.map((t) => [t.id, t.sources]),
    [
      ['tp-a', [{ materialId: 'm-1', title: 'm-1', purpose: 'Voci' }]],
      ['tp-b', []],
    ],
  );
  assert.deepEqual(
    listed.gaps.map((g) => [g.text, g.reported]),
    [
      ['tp-b', false],
      ['Uhrzeit', true],
    ],
  );
});
