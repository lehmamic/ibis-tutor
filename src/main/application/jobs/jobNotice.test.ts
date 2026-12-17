import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobNotice } from './jobNotice.ts';

test('a finished job gets a title by its kind, a failed one the same title for all, and the same hint', () => {
  const done = jobNotice({ kind: 'lesson', outcome: 'done' });
  assert.deepEqual(done, {
    title: 'Eine neue Lektion ist geschrieben',
    body: 'Klick hier, um es in Ibis Tutor anzusehen.',
  });
  assert.equal(jobNotice({ kind: 'lesson', outcome: 'failed' }).title, 'Ein Auftrag hat nicht geklappt');
});
