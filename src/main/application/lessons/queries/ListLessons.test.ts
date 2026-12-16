import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson } from '../../../../../test/fakes/lessons.ts';
import { RequestLessonCommand } from '../commands/RequestLesson.ts';
import { ListLessonsQuery } from './ListLessons.ts';

test('the lessons of a topic: ready ones and those still written or waiting, not withdrawn ones', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [
    {
      ...newLesson('ls-1', { missing: [{ block: 'Uhr', why: 'fehlt' }] }),
      status: 'ready',
      progress: { solved: [], finished: 'x' },
    },
    { ...newLesson('ls-2'), status: 'withdrawn', progress: { solved: [] } },
    { ...newLesson('ls-3', { topicId: 'tp-b' }), status: 'ready', progress: { solved: [] } },
  ]);
  const queued = await w.mediator.send(RequestLessonCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    objective: 'Neues Ziel',
    reason: 'neu',
  });
  const list = await w.mediator.send(ListLessonsQuery, { kidId: KID, topicId: 'tp-a' });
  assert.deepEqual(
    list.map((l) => [l.id, l.status, l.finished]),
    [
      ['ls-1', 'ready', true],
      [queued.jobId, 'writing', false],
    ],
  );
  assert.deepEqual(list[0].missing, [{ block: 'Uhr', why: 'fehlt' }]);
});
