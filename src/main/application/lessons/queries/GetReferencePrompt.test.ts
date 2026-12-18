import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson, readySheet } from '../../../../../test/fakes/lessons.ts';
import { feedbackNote, STEP_QUESTION, STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
import { RequestReferenceCommand } from '../commands/RequestReference.ts';
import { GetReferencePromptQuery } from './GetReferencePrompt.ts';

test('the prompt holds the current version and only the new lessons, without their questions', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [
    { ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } },
    { ...newLesson('ls-2', { title: 'Die Geschwister' }), status: 'ready', progress: { solved: [] } },
  ]);
  w.references.files.set(KID, [readySheet({ versions: [{ ...readySheet().versions[0], lessonIds: ['ls-1'] }] })]);
  const { jobId } = await w.mediator.send(RequestReferenceCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    reason: 'Neue Lektion',
  });
  const prompt = await w.mediator.send(GetReferencePromptQuery, { kidId: KID, jobId: jobId! });
  assert.equal(prompt.current?.version, 1);
  assert.deepEqual(
    prompt.newLessons.map((l) => l.id),
    ['ls-2'],
  );
  assert.ok(prompt.newLessons[0].blocks.every((b) => b.type !== ('question' as string)));
  assert.deepEqual(
    prompt.lessons.map((l) => l.id),
    ['ls-1', 'ls-2'],
  );
  assert.deepEqual(
    prompt.sources.map((s) => s.materialId),
    ['m-1'],
  );
  assert.equal(prompt.reason, 'Neue Lektion');
});

test('a prompt for a job that is no sheet job is refused', async () => {
  const w = lessonWorld();
  await assert.rejects(w.mediator.send(GetReferencePromptQuery, { kidId: KID, jobId: 'job-99' }), /Auftrag/);
});

test('a withdrawn sheet sends no current version to Claude', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet({ status: 'withdrawn' })]);
  const { jobId } = await w.mediator.send(RequestReferenceCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    reason: 'Neu',
  });
  const prompt = await w.mediator.send(GetReferencePromptQuery, { kidId: KID, jobId: jobId! });
  assert.equal(prompt.current, null);
});

test('the prompt carries the way from school and its photos', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  w.workspace.notes.files.set(KID, [feedbackNote({ topicId: 'tp-a' }, { question: STEP_QUESTION, photo: 'heft.jpg' })]);
  const { jobId } = await w.mediator.send(RequestReferenceCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    reason: 'Neue Lektion',
  });
  const prompt = await w.mediator.send(GetReferencePromptQuery, { kidId: KID, jobId: jobId! });
  assert.deepEqual(
    prompt.schoolWays?.map((s) => [s.way, s.question]),
    [[STEP_WAY, STEP_QUESTION]],
  );
  assert.deepEqual(prompt.schoolWayPhotos, ['heft.jpg']);
});
