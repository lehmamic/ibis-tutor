import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, mockExam, readySheet } from '../../../../../test/fakes/lessons.ts';
import { MOCK_EXAM } from '../mockExam.ts';
import { GetReferenceQuery } from './GetReference.ts';

test('the kid reads the current version of the sheet with its blocks and sources', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet({}, 2)]);
  const view = await w.mediator.send(GetReferenceQuery, { kidId: KID, topicId: 'tp-a' });
  assert.deepEqual([view.version, view.latest, view.title], [2, 2, 'Die Familie 2']);
  assert.deepEqual([view.subjectId, view.topicId], ['fr', 'tp-a']);
  assert.deepEqual(view.blocks, [{ type: 'rule', text: 'Merksatz 2', source: 'm-1, S. 72' }]);
});

test('an older version is for the parents only', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet({}, 2)]);
  await assert.rejects(w.mediator.send(GetReferenceQuery, { kidId: KID, topicId: 'tp-a', version: 1 }));
  w.actor.parentsOpen = true;
  const view = await w.mediator.send(GetReferenceQuery, { kidId: KID, topicId: 'tp-a', version: 1 });
  assert.deepEqual([view.version, view.title], [1, 'Die Familie']);
  await assert.rejects(w.mediator.send(GetReferenceQuery, { kidId: KID, topicId: 'tp-a', version: 7 }), /Fassung/);
});

test('no sheet for a topic without one, a withdrawn sheet or during a mock exam', async () => {
  const w = lessonWorld();
  await assert.rejects(w.mediator.send(GetReferenceQuery, { kidId: KID, topicId: 'tp-a' }), /keinen Spickzettel/);
  w.references.files.set(KID, [readySheet({ status: 'withdrawn' })]);
  await assert.rejects(w.mediator.send(GetReferenceQuery, { kidId: KID, topicId: 'tp-a' }), /keinen Spickzettel/);
  w.references.files.set(KID, [readySheet()]);
  mockExam(w);
  await assert.rejects(w.mediator.send(GetReferenceQuery, { kidId: KID, topicId: 'tp-a' }), {
    message: MOCK_EXAM.forKid,
  });
});
