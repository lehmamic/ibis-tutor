import assert from 'node:assert/strict';
import { test } from 'node:test';

import { closeRun, freshRun, type JobActivity, nextProgress, readingFile, stepsOf, UNREADABLE } from './jobProgress.ts';
import type { JobKind, JobRun } from './types.ts';

const at = (second: number) => new Date(Date.UTC(2026, 11, 11, 10, 0, second)).toISOString();

function play(kind: JobKind, activities: [number, JobActivity][], run = freshRun(at(0))): JobRun {
  for (const [second, activity] of activities) run = nextProgress(kind, run, activity, at(second)) ?? run;
  return run;
}

const FILES: JobActivity = { type: 'files', files: ['a.jpg', 'b.jpg'], pages: 2 };

test('material moves from reading each file to checking the maths to writing, and keeps the time of each step', () => {
  const run = play('material', [
    [0, FILES],
    [5, { type: 'read', file: 'a.jpg' }],
    [9, { type: 'readDone', file: 'a.jpg' }],
    [10, { type: 'read', file: 'b.jpg' }],
    [12, { type: 'readFailed', file: 'b.jpg' }],
    [20, { type: 'skill', name: 'solve-math-rigorously' }],
    [50, { type: 'answer' }],
  ]);
  assert.equal(run.step, 'writing');
  assert.deepEqual(run.files, [
    { file: 'a.jpg', state: 'read' },
    { file: 'b.jpg', state: 'problem', reason: UNREADABLE },
  ]);
  assert.deepEqual(run.steps, [
    { step: 'starting', ms: 5000 },
    { step: 'reading', ms: 15000 },
    { step: 'checkingMath', ms: 30000 },
  ]);
  assert.deepEqual(stepsOf('material', run), ['starting', 'reading', 'checkingMath', 'writing']);
  const timing = closeRun('material', run, 'read', 1, at(60));
  assert.deepEqual(
    [timing.totalMs, timing.pages, timing.files, timing.steps.at(-1)],
    [60000, 2, 2, { step: 'writing', ms: 10000 }],
  );
});

test('steps only move forward, and a sentence before reading does not count as the answer', () => {
  const run = play('material', [
    [0, FILES],
    [1, { type: 'answer' }],
    [2, { type: 'read', file: 'a.jpg' }],
  ]);
  assert.equal(run.step, 'reading');
  assert.equal(readingFile(run), 1);
  assert.equal(nextProgress('material', run, { type: 'skill', name: 'material' }, at(3)), null);
  const writing = play(
    'material',
    [
      [3, { type: 'readDone', file: 'a.jpg' }],
      [4, { type: 'read', file: 'b.jpg' }],
      [5, { type: 'readDone', file: 'b.jpg' }],
      [6, { type: 'answer' }],
    ],
    run,
  );
  assert.equal(writing.step, 'writing');
  assert.equal(nextProgress('material', writing, { type: 'read', file: 'a.jpg' }, at(7)), null);
});

test('maths is a step only for material that is checked with the maths skill', () => {
  const run = play('material', [
    [0, { type: 'files', files: [], pages: 1 }],
    [3, { type: 'answer' }],
  ]);
  assert.deepEqual(stepsOf('material', run), ['starting', 'writing']);
  assert.deepEqual(stepsOf('exercises', run), ['starting', 'writing']);
  assert.deepEqual(stepsOf('worksheet-check', run), ['starting', 'reading', 'checking']);
});

test('a worksheet check reads the photo and then checks; exercises only write', () => {
  const check = play('worksheet-check', [
    [1, { type: 'answer' }],
    [2, { type: 'read', file: 'scan.jpg' }],
    [8, { type: 'answer' }],
  ]);
  assert.deepEqual([check.step, check.steps.map((s) => s.step)], ['checking', ['starting', 'reading']]);
  const exercises = play('exercises', [
    [2, { type: 'read', file: 'x' }],
    [8, { type: 'answer' }],
  ]);
  assert.deepEqual([exercises.step, exercises.steps], ['writing', [{ step: 'starting', ms: 8000 }]]);
});

test('a resumed run starts fresh but says where the last one stopped', () => {
  const before = play('material', [
    [0, FILES],
    [5, { type: 'read', file: 'a.jpg' }],
    [9, { type: 'readDone', file: 'a.jpg' }],
    [10, { type: 'read', file: 'b.jpg' }],
  ]);
  const resumed = freshRun(at(30), before);
  assert.deepEqual(resumed.resumed, { step: 'reading', file: 2 });
  assert.deepEqual([resumed.step, resumed.startedAt, resumed.pages], ['starting', at(30), 2]);
  assert.ok(resumed.files.every((f) => f.state === 'waiting'));
  assert.deepEqual(freshRun(at(40), resumed).resumed, { step: 'reading', file: 2 });
  assert.equal(freshRun(at(0)).resumed, undefined);
});

test('a revision draws and then writes; material shows the drawing step only when Claude draws', () => {
  const revision = play('representation', [
    [2, { type: 'drawing' }],
    [9, { type: 'answer' }],
  ]);
  assert.deepEqual([revision.step, revision.steps.map((s) => s.step)], ['writing', ['starting', 'drawing']]);
  assert.deepEqual(stepsOf('representation', revision), ['starting', 'drawing', 'writing']);
  const material = play('material', [
    [1, FILES],
    [2, { type: 'read', file: 'a.jpg' }],
    [4, { type: 'drawing' }],
  ]);
  assert.deepEqual(
    [material.step, stepsOf('material', material)],
    ['drawing', ['starting', 'reading', 'drawing', 'writing']],
  );
  assert.deepEqual(stepsOf('material', play('material', [[1, FILES]])), ['starting', 'reading', 'writing']);
});

test('a file stays a problem only while its last read failed', () => {
  const failed = play('material', [
    [0, FILES],
    [1, { type: 'read', file: 'a.jpg' }],
    [2, { type: 'readFailed', file: 'a.jpg' }],
  ]);
  assert.deepEqual(failed.files[0], { file: 'a.jpg', state: 'problem', reason: UNREADABLE });
  const read = play('material', [[3, { type: 'readDone', file: 'a.jpg' }]], failed);
  assert.deepEqual(read.files[0], { file: 'a.jpg', state: 'read' });
  const again = play('material', [[4, { type: 'readFailed', file: 'a.jpg' }]], read);
  assert.deepEqual(again.files[0], { file: 'a.jpg', state: 'problem', reason: UNREADABLE });
  assert.equal(nextProgress('material', read, { type: 'readDone', file: 'b.jpg' }, at(5)), null);
});

test('a run knows the agent that works, and its timing keeps the agent and the reason', () => {
  const now = '2026-12-18T10:00:00.000Z';
  const first = nextProgress('material', freshRun(now), { type: 'agent', agent: 'claude' }, now)!;
  assert.equal(first.agent, 'claude');
  assert.equal(nextProgress('material', first, { type: 'agent', agent: 'claude' }, now), null);
  const second = nextProgress('material', first, { type: 'agent', agent: 'antigravity', insteadOf: 'claude' }, now)!;
  const { agent, insteadOf } = closeRun('material', second, 'read', 1, now);
  assert.deepEqual([agent, insteadOf], ['antigravity', 'claude']);
  const back = nextProgress('material', second, { type: 'agent', agent: 'claude' }, now)!;
  assert.ok(!('insteadOf' in back));
});

test('a homework photo is read and transcribed, without a maths check or a drawing', () => {
  const at = '2026-12-11T10:00:00.000Z';
  const steps = (activity: JobActivity, run: JobRun) => nextProgress('photo-reading', run, activity, at) ?? run;
  let run = steps({ type: 'files', files: ['a.jpg'], pages: 1 }, freshRun(at));
  run = steps({ type: 'read', file: 'a.jpg' }, run);
  assert.equal(run.step, 'reading');
  run = steps({ type: 'skill', name: 'solve-math-rigorously' }, run);
  assert.equal(run.step, 'reading');
  assert.deepEqual(stepsOf('photo-reading', run), ['starting', 'reading', 'writing']);
});
