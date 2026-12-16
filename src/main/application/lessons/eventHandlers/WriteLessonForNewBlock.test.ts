import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson } from '../../../../../test/fakes/lessons.ts';
import type { Session } from '../../../domain/kids/types.ts';
import { WriteLessonForNewBlock } from './WriteLessonForNewBlock.ts';

const finished = {
  type: 'PracticeFinished',
  right: 0,
  total: 3,
  mode: 'mixed',
  subjectName: 'Französisch',
  covers: '',
} as const;

const BLOCK = 'la oder le';

const wrongSession = (date: string, mistakes: number) =>
  ({
    date,
    subject: 'fr',
    mode: 'mixed',
    total: mistakes,
    correct: 0,
    tasks: Array.from({ length: mistakes }, () => ({ taskId: 't-m-1', correct: false, given: 'x', tag: BLOCK })),
  }) as unknown as Session;

function withGeneralLesson(w: ReturnType<typeof lessonWorld>) {
  w.lessons.files.set(KID, [{ ...newLesson('l-1'), status: 'ready', progress: { solved: [] } }]);
}

async function queuedLessons(w: ReturnType<typeof lessonWorld>, run: () => Promise<void>) {
  w.jobs.begin(KID);
  w.sessions.begin(KID);
  try {
    await run();
    return (await w.jobs.loadAll(KID)).filter((j) => j.kind === 'lesson').map((j) => j.state);
  } finally {
    w.sessions.end(KID);
    w.jobs.end(KID);
  }
}

test('a stumbling block on a topic with a general lesson gets its own lesson, with the block as focus', async () => {
  const w = lessonWorld();
  withGeneralLesson(w);
  w.record.sessions.push(wrongSession('2026-12-05T10:00:00.000Z', 2), wrongSession('2026-12-06T10:00:00.000Z', 2));
  const handler = new WriteLessonForNewBlock(w.deps, 'PracticeFinished');
  assert.equal(handler.type, 'PracticeFinished');
  const queued = await queuedLessons(w, () => handler.handle(KID, finished));
  assert.equal(queued.length, 1);
  assert.equal(queued[0].lesson?.request.focus, BLOCK);
  assert.equal(queued[0].lesson?.request.objective, 'Ich kann die Wörter der Familie.');
});

test('a stumbling block formed by the practice that just ended gets a lesson before the practice is saved', async () => {
  const w = lessonWorld();
  w.record.sessions.push(wrongSession('2026-12-05T10:00:00.000Z', 2));
  const handler = new WriteLessonForNewBlock(w.deps, 'PracticeFinished');
  const queued = await queuedLessons(w, async () => {
    w.sessions.add(KID, wrongSession('2026-12-06T10:00:00.000Z', 2));
    await handler.handle(KID, finished);
  });
  assert.equal(queued.length, 1);
  assert.equal(queued[0].lesson?.request.focus, BLOCK);
});

test('a block that already has a lesson with its focus gets no second one', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('l-1', { focus: BLOCK }), status: 'ready', progress: { solved: [] } }]);
  w.record.sessions.push(wrongSession('2026-12-05T10:00:00.000Z', 2), wrongSession('2026-12-06T10:00:00.000Z', 2));
  const handler = new WriteLessonForNewBlock(w.deps, 'PracticeFinished');
  assert.equal((await queuedLessons(w, () => handler.handle(KID, finished))).length, 0);
});

test('a block whose lesson job failed is not asked again after the next practice', async () => {
  const w = lessonWorld();
  w.jobs.files.set('job-1', {
    id: 'job-1',
    kind: 'lesson',
    file: '',
    subjectId: 'fr',
    subject: 'Französisch',
    topicId: 'tp-a',
    title: `Lektion: ${BLOCK}`,
    status: 'failed',
    created: '2026-12-05T08:00:00.000Z',
    lesson: { request: { objective: 'Ich kann die Wörter der Familie.', focus: BLOCK, reason: 'Stolperstein' } },
  });
  w.record.sessions.push(wrongSession('2026-12-05T10:00:00.000Z', 2), wrongSession('2026-12-06T10:00:00.000Z', 2));
  const handler = new WriteLessonForNewBlock(w.deps, 'PracticeFinished');
  const queued = await queuedLessons(w, () => handler.handle(KID, finished));
  assert.deepEqual(
    queued.map((j) => j.id),
    ['job-1'],
  );
});

test('without stumbling blocks nothing is written', async () => {
  const w = lessonWorld();
  const handler = new WriteLessonForNewBlock(w.deps, 'WorksheetDiagnosed');
  const queued = await queuedLessons(w, () =>
    handler.handle(KID, { type: 'WorksheetDiagnosed', sheetId: 'ws-1', code: 'A1', found: [] }),
  );
  assert.equal(queued.length, 0);
});

test('a failure while reading the blocks is logged and never fails the command', async () => {
  const w = lessonWorld();
  const broken = { recent: () => Promise.reject(new Error('disk')), added: () => [] };
  const handler = new WriteLessonForNewBlock({ ...w.deps, sessions: broken }, 'PracticeFinished');
  assert.equal((await queuedLessons(w, () => handler.handle(KID, finished))).length, 0);
  assert.ok(w.logger.at('warn').some((e) => e.event === 'lesson.notWrittenAhead'));
});
