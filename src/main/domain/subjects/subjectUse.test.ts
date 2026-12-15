import assert from 'node:assert/strict';
import { test } from 'node:test';

import { subjectStillUsed } from './subjectUse.ts';

test('a subject is still used by a session or by another job, not by the job that leaves it', () => {
  const jobs = [
    { id: 'job-1', subjectId: 'ma' },
    { id: 'job-2', subjectId: 'fr' },
  ];
  assert.equal(subjectStillUsed(new Set(['de']), jobs, 'de', 'job-1'), true);
  assert.equal(subjectStillUsed(new Set(), jobs, 'fr', 'job-1'), true);
  assert.equal(subjectStillUsed(new Set(), jobs, 'ma', 'job-1'), false);
});
