import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson } from '../../../../../test/fakes/lessons.ts';
import { FinishLessonCommand } from './FinishLesson.ts';

test('a lesson ends once, after all its questions were answered right', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [1] } }]);
  await assert.rejects(w.mediator.send(FinishLessonCommand, { kidId: KID, lessonId: 'ls-1' }), /alle Fragen/);
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [1, 3] } }]);
  assert.equal(await w.mediator.send(FinishLessonCommand, { kidId: KID, lessonId: 'ls-1' }), true);
  assert.equal(await w.mediator.send(FinishLessonCommand, { kidId: KID, lessonId: 'ls-1' }), false);
  assert.ok(w.lessons.of(KID)[0].progress.finished);
  assert.deepEqual(
    w.raised().map((e) => e.type),
    ['LessonFinished'],
  );
});
