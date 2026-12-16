import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson } from '../../../../../test/fakes/lessons.ts';
import { ShowLessonCommand } from './ShowLesson.ts';

test('Ibis opens a ready lesson for the kid and is told not to skip its questions', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  const said = await w.mediator.send(ShowLessonCommand, { kidId: KID, token: 't', lessonId: 'ls-1' });
  assert.deepEqual(w.talk.opened, [{ page: 'lesson', focus: 'ls-1' }]);
  assert.match(said, /never skip/);
});

test('a withdrawn or unknown lesson is not shown, nor one during a practice', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [
    { ...newLesson('ls-1'), status: 'withdrawn', progress: { solved: [] } },
    { ...newLesson('ls-2'), status: 'ready', progress: { solved: [] } },
  ]);
  await assert.rejects(
    w.mediator.send(ShowLessonCommand, { kidId: KID, token: 't', lessonId: 'ls-1' }),
    /Diese Lektion gibt es nicht/,
  );
  w.talk.practising = true;
  await assert.rejects(w.mediator.send(ShowLessonCommand, { kidId: KID, token: 't', lessonId: 'ls-2' }), /practising/);
  assert.deepEqual(w.talk.opened, []);
});
