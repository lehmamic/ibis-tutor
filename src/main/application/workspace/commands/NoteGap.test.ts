import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { NoteGapCommand } from './NoteGap.ts';

test('Ibis reports a gap in a subject, optionally for a topic of that subject', async () => {
  const w = ibisWorld();
  const gap = await w.flat(NoteGapCommand, { subjectId: 'fr', topicId: 'tp-a', text: 'Uhrzeit fehlt' });
  assert.deepEqual([gap.subject, gap.topicId, gap.by], ['fr', 'tp-a', 'ibis']);
  await assert.rejects(w.flat(NoteGapCommand, { subjectId: 'fr', topicId: 'tp-m', text: 'x' }), /Unknown topic/);
  await assert.rejects(w.flat(NoteGapCommand, { subjectId: 'fr', text: '' }), /needs a text/);
  assert.equal(w.workspace.sources.of(KID).gaps.length, 1);
});
