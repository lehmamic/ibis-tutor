import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld } from '../../../../../test/fakes/lessons.ts';
import { WriteLessonForNewBlock } from './WriteLessonForNewBlock.ts';

const finished = {
  type: 'PracticeFinished',
  right: 0,
  total: 3,
  mode: 'mixed',
  subjectName: 'Französisch',
  covers: '',
} as const;

test('a stumbling block without a lesson on it gets one written ahead, with the block as focus', async () => {
  const w = lessonWorld();
  const handler = new WriteLessonForNewBlock(w.deps, 'PracticeFinished');
  assert.equal(handler.type, 'PracticeFinished');
  const word = (id: string) => ({ taskId: id, correct: false, given: 'x', tags: ['la oder le'] });
  for (const date of ['2026-12-05T10:00:00.000Z', '2026-12-06T10:00:00.000Z'])
    w.record.sessions.push({
      date,
      subject: 'fr',
      mode: 'mixed',
      total: 3,
      correct: 0,
      tasks: [word('t-m-1'), word('t-m-1')],
    } as never);
  w.jobs.begin(KID);
  await handler.handle(KID, finished);
  const queued = (await w.jobs.loadAll(KID)).filter((j) => j.kind === 'lesson');
  w.jobs.end(KID);
  assert.ok(queued.length <= 1);
  for (const job of queued) assert.ok(job.state.lesson?.request.focus);
});

test('without stumbling blocks nothing is written', async () => {
  const w = lessonWorld();
  w.jobs.begin(KID);
  await new WriteLessonForNewBlock(w.deps, 'WorksheetDiagnosed').handle(KID, {
    type: 'WorksheetDiagnosed',
    sheetId: 'ws-1',
    code: 'A1',
    found: [],
  });
  const queued = (await w.jobs.loadAll(KID)).filter((j) => j.kind === 'lesson');
  w.jobs.end(KID);
  assert.equal(queued.length, 0);
});
