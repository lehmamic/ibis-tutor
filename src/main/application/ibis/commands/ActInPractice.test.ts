import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import type { TutorAction } from '../../../../shared/contracts/inputs.ts';
import { ActInPracticeCommand } from './ActInPractice.ts';
import { ShowTaskCommand } from './ShowTask.ts';

const act = (w: ReturnType<typeof ibisWorld>, action: TutorAction) =>
  w.as('kid').send(ActInPracticeCommand, { kidId: KID, action });

test('an answer is checked by the app, shown at once and told to Ibis', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  await act(w, { type: 'answer', text: 'falsch' });
  assert.equal(episode.view.task?.state, 'retry');
  assert.match(episode.told.at(-1)!, /wrong/);
  await act(w, { type: 'answer', text: 'sol-a1' });
  assert.equal(episode.view.task?.state, 'right');
  assert.deepEqual(episode.view.results, [false]);
});

test('help and questions go to Ibis; in test mode help says nothing', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  await act(w, { type: 'help' });
  assert.match(episode.told.at(-1)!, /pressed «Hilfe» on task/);
  await act(w, { type: 'message', text: 'Was heisst das?' });
  assert.deepEqual(episode.asked, ['Was heisst das?']);

  const test = await w.start({ subjectId: 'fr', mode: 'test' });
  await act(w, { type: 'help' });
  assert.deepEqual(test.told, []);
});

test('stop asks Ibis to say goodbye; without Claude the app saves the practice itself', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  await act(w, { type: 'answer', text: 'sol-a1' });
  await act(w, { type: 'stop' });
  assert.match(episode.told.at(-1)!, /call finish_session/);
  assert.equal(w.record.sessions.length, 0);
  episode.isOpen = false;
  await act(w, { type: 'stop' });
  assert.equal(episode.end?.total, 1);
  assert.equal(w.record.sessions.length, 1);
});

test('without a practice the kid is told so', async () => {
  const w = ibisWorld();
  await assert.rejects(act(w, { type: 'help' }), /Keine Übung offen/);
});

test('an answer for a task that is no longer on the screen is not counted, and Ibis hears why', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  const first = episode.view.task!.shownId;
  await w.tool(ShowTaskCommand, { taskId: 'a2' });
  await act(w, { type: 'answer', text: 'sol-a1', shownId: first });
  assert.match(episode.told.at(-1)!, /no longer on the screen\. It was not counted/);
  assert.equal((await w.practices.load(KID, 'ibis'))!.current?.attempts.length ?? 0, 0);
  await act(w, { type: 'answer', text: 'sol-a2' });
  assert.equal(episode.view.task?.state, 'right');
});

test('after a wrong task the next one waits for «Weiter», and Ibis hears when the kid moves on', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  for (const text of ['x', 'y', 'z']) await act(w, { type: 'answer', text });
  assert.match(episode.told.at(-1)!, /keeps it until the kid presses «Weiter»/);
  assert.deepEqual([episode.view.task?.waiting, episode.view.task?.given], [true, 'z']);

  const held = await w.tool(ShowTaskCommand, { taskId: 'a2' });
  assert.equal(held.held, true);
  assert.equal(episode.view.task?.solution, 'sol-a1');

  await act(w, { type: 'next' });
  assert.equal(episode.view.task?.shownId, held.shownId);
  assert.equal(episode.view.task?.state, 'ask');
  assert.equal(episode.told.at(-1), `[app] The kid pressed «Weiter». Task ${held.shownId} is on the screen now.`);
  assert.equal((await w.practices.load(KID, 'ibis'))!.current?.shownId, held.shownId);

  const told = episode.told.length;
  await act(w, { type: 'next' });
  assert.equal(episode.told.length, told);
});

test('«Weiter» before Ibis shows a task asks Ibis for the next one', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  for (const text of ['x', 'y', 'z']) await act(w, { type: 'answer', text });
  await act(w, { type: 'next' });
  assert.match(episode.told.at(-1)!, /Show the next task or finish/);
  assert.equal(episode.view.task?.waiting, undefined);
  const next = await w.tool(ShowTaskCommand, { taskId: 'a2' });
  assert.equal(next.held, undefined);
  assert.equal(episode.view.task?.shownId, next.shownId);
});
