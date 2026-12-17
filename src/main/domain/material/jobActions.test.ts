import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobActions } from './jobActions.ts';

const lessonRequest = { objective: 'Brüche addieren', reason: 'neu' };

test('a waiting job is approved by the parents, or tried again in the adults mode', () => {
  const waiting = { kind: 'material' as const, status: 'waiting' as const, materialId: 'm-1' };
  assert.deepEqual(jobActions(waiting, false), {
    correct: true,
    cancel: false,
    fixFiles: true,
    decide: 'approve',
    retry: false,
    withdrawFailed: false,
    waitsForParents: true,
    openForParents: true,
    attention: true,
    notice: false,
    withdraw: false,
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

test('running material and exercise jobs can be cancelled, a sheet check cannot; files change only before approval', () => {
  for (const kind of ['material', 'exercises'] as const)
    assert.equal(jobActions({ kind, status: 'running' }, false).cancel, true);
  assert.equal(jobActions({ kind: 'worksheet-check', status: 'running' }, false).cancel, false);
  assert.equal(jobActions({ status: 'failed', materialId: 'm-1' }, false).fixFiles, true);
  assert.equal(jobActions({ status: 'approved', materialId: 'm-1' }, false).fixFiles, false);
  assert.equal(jobActions({ kind: 'exercises', status: 'waiting' }, false).fixFiles, false);
});

test('a find has no files to fix; the parents decide it like material', () => {
  const find = jobActions({ kind: 'source', status: 'waiting', materialId: 'm-1' }, false);
  assert.deepEqual([find.fixFiles, find.decide, find.waitsForParents], [false, 'approve', true]);
  const search = jobActions({ kind: 'source-search', status: 'running' }, false);
  assert.deepEqual([search.cancel, search.decide, search.fixFiles], [true, null, false]);
});

test('a lesson the app showed directly waits in the inbox until the parents saw or withdrew it', () => {
  const shown = jobActions(
    { kind: 'lesson', status: 'approved', lesson: { request: lessonRequest, noticed: false } },
    false,
  );
  assert.deepEqual([shown.notice, shown.withdraw, shown.openForParents], [true, true, true]);
  const seen = jobActions(
    { kind: 'lesson', status: 'approved', lesson: { request: lessonRequest, noticed: true } },
    false,
  );
  assert.deepEqual([seen.notice, seen.withdraw, seen.openForParents], [false, false, false]);
  const waiting = jobActions({ kind: 'lesson', status: 'waiting', lesson: { request: lessonRequest } }, false);
  assert.deepEqual([waiting.decide, waiting.fixFiles, waiting.correct], ['approve', false, false]);
});

test('a sheet version the app showed directly waits in the inbox until the parents saw it', () => {
  const reference = { request: { reason: 'neu' }, lessonIds: [] };
  const shown = jobActions(
    { kind: 'reference', status: 'approved', reference: { ...reference, noticed: false } },
    false,
  );
  assert.deepEqual([shown.notice, shown.withdraw, shown.openForParents], [true, true, true]);
  const seen = jobActions({ kind: 'reference', status: 'approved', reference: { ...reference, noticed: true } }, false);
  assert.deepEqual([seen.notice, seen.withdraw, seen.openForParents], [false, false, false]);
});

test('a job needs attention while it runs, waits, failed or was shown unseen; a sheet check too', () => {
  for (const status of ['running', 'waiting', 'failed'] as const)
    assert.equal(jobActions({ status, materialId: 'm-1' }, false).attention, true);
  assert.equal(jobActions({ kind: 'worksheet-check', status: 'running' }, false).attention, true);
  const unseen = { kind: 'lesson' as const, status: 'approved' as const };
  assert.equal(jobActions({ ...unseen, lesson: { request: lessonRequest, noticed: false } }, false).attention, true);
  assert.equal(jobActions({ ...unseen, lesson: { request: lessonRequest, noticed: true } }, false).attention, false);
  assert.equal(jobActions({ status: 'approved', materialId: 'm-1' }, false).attention, false);
  assert.equal(jobActions({ status: 'approved', materialId: 'm-1' }, true).attention, false);
  assert.equal(jobActions({ status: 'rejected', materialId: 'm-1' }, false).attention, false);
});
