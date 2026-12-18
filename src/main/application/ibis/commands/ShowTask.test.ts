import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { REPEATS_HOMEWORK } from '../../methods/homeworkNow.ts';
import { ActInPracticeCommand } from './ActInPractice.ts';
import { ShowTaskCommand } from './ShowTask.ts';

test('a shown task goes to the screen without its solution, and Claude gets the solution', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'a1', wordId: 'w-a' }), /either taskId or wordId/);
  const shown = await w.tool(ShowTaskCommand, { taskId: 'a1' });
  assert.deepEqual(shown.solutions, ['sol-a1']);
  assert.equal(shown.onScreen, 'Frage a1');
  assert.equal(episode.view.task?.state, 'ask');
  assert.ok(!JSON.stringify(episode.view).includes('sol-a1'));
  const word = await w.tool(ShowTaskCommand, { wordId: 'w-a' });
  assert.deepEqual(word.solutions, ['la mère']);
});

test('a topic practice shows only tasks and words of its topics, and never one of another subject', async () => {
  const w = ibisWorld();
  await w.start({ topicId: 'tp-a' });
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'b1' }), /Not found/);
  await assert.rejects(w.tool(ShowTaskCommand, { wordId: 'w-b' }), /Not found/);
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'm1' }), /Not found/);
});

test('a finished practice shows nothing more', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  episode.finished({ summary: '', right: 0, total: 0 });
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'a1' }, episode), /The session is finished/);
});

test('after a right answer the next task comes at once', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  await w.as('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'answer', text: 'sol-a1' } });
  const next = await w.tool(ShowTaskCommand, { taskId: 'a2' });
  assert.equal(next.held, undefined);
  assert.equal(episode.view.task?.shownId, next.shownId);
});

test('a task of the open homework is refused, after two weeks it is shown', async () => {
  const w = ibisWorld();
  await w.start();
  w.jobs.files.set('job-hw', homeworkJob(['Frage a1']));
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'a1' }), { message: REPEATS_HOMEWORK.message });
  assert.ok(await w.tool(ShowTaskCommand, { taskId: 'a2' }));
  w.jobs.files.set('job-hw', homeworkJob(['Frage a1'], { created: '2026-11-22T08:00:00.000Z' }));
  assert.ok(await w.tool(ShowTaskCommand, { taskId: 'a1' }));
});
