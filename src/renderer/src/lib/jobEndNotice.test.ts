import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { JobEndNoteView } from '../../../shared/views/material.ts';
import { noticeTarget } from './jobEndNotice.ts';

const note = (kidId: string, kind: JobEndNoteView['kind'] = 'material'): JobEndNoteView => ({
  kidId,
  jobId: 'job-1',
  kind,
  outcome: 'done',
});

test('a learner sees only their own end notice and goes to the page of the job, or to the result of a checked sheet', () => {
  const view = { kind: 'learner', learner: 'mia' } as const;
  assert.deepEqual(noticeTarget(view, note('mia')), { page: 'material' });
  assert.deepEqual(noticeTarget(view, note('mia', 'exercises')), { page: 'material' });
  assert.deepEqual(noticeTarget(view, note('mia', 'worksheet-check')), { sheetOfJob: 'job-1' });
  assert.equal(noticeTarget(view, note('ben')), null);
});

test('the parents see every kid’s material end notice and go to the approvals', () => {
  const view = { kind: 'parents' } as const;
  assert.deepEqual(noticeTarget(view, note('mia')), { parentsTab: 'approvals' });
  assert.deepEqual(noticeTarget(view, note('ben', 'exercises')), { parentsTab: 'approvals' });
});

test('the parents do not see a sheet check, because the approvals do not list it', () => {
  assert.equal(noticeTarget({ kind: 'parents' }, note('ben', 'worksheet-check')), null);
});

test('without a learner no end notice shows', () => {
  assert.equal(noticeTarget({ kind: 'none' }, note('mia')), null);
});
