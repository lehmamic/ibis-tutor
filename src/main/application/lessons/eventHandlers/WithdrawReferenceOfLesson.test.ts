import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson, readySheet } from '../../../../../test/fakes/lessons.ts';
import { WithdrawLessonCommand } from '../commands/WithdrawLesson.ts';

test('a withdrawn lesson withdraws the sheet whose current version lists it', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  w.references.files.set(KID, [readySheet({ versions: [{ ...readySheet().versions[0], lessonIds: ['ls-1'] }] })]);
  w.actor.parentsOpen = true;
  assert.equal(await w.mediator.send(WithdrawLessonCommand, { kidId: KID, lessonId: 'ls-1' }), true);
  assert.equal(w.references.of(KID)[0].status, 'withdrawn');
  assert.ok(w.raised().some((e) => e.type === 'ReferenceWithdrawn'));
});

test('a withdrawn lesson the sheet does not list leaves the sheet alone', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  w.references.files.set(KID, [readySheet()]);
  w.actor.parentsOpen = true;
  await w.mediator.send(WithdrawLessonCommand, { kidId: KID, lessonId: 'ls-1' });
  assert.equal(w.references.of(KID)[0].status, 'ready');
});
