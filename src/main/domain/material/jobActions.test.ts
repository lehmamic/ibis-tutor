import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobActions } from './jobActions.ts';

test('a waiting job is approved by the parents, or tried again in the adults mode', () => {
  const waiting = { kind: 'material' as const, status: 'waiting' as const, materialId: 'm-1' };
  assert.deepEqual(jobActions(waiting, false), {
    correct: true,
    decide: 'approve',
    retry: false,
    withdrawFailed: false,
    waitsForParents: true,
    openForParents: true,
  });
  assert.equal(jobActions(waiting, true).decide, 'retry');
  assert.equal(jobActions(waiting, true).correct, false);
});

test('adults correct an approved job and count a failed one as waiting', () => {
  assert.equal(jobActions({ status: 'approved', materialId: 'm-1' }, true).correct, true);
  const failed = jobActions({ status: 'failed', materialId: 'm-1' }, true);
  assert.deepEqual([failed.retry, failed.withdrawFailed, failed.waitsForParents], [true, true, true]);
  assert.equal(jobActions({ status: 'failed', materialId: 'm-1' }, false).waitsForParents, false);
});

test('a worksheet check never waits for the parents', () => {
  const check = jobActions({ kind: 'worksheet-check', status: 'waiting' }, false);
  assert.deepEqual([check.waitsForParents, check.openForParents], [false, false]);
});
