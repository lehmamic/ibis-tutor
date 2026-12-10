import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { FinishSessionCommand } from './FinishSession.ts';
import { ShowTaskCommand } from './ShowTask.ts';

test('finishing saves the session, ticks off the plan step and shows the end screen once', async () => {
  const w = ibisWorld();
  const episode = await w.start({ stepId: 's-1' });
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  (await w.practices.load(KID, 'ibis'))!.answer('sol-a1');
  assert.match(await w.tool(FinishSessionCommand, { summary: 'Gut geübt.' }), /Saved/);
  assert.deepEqual([episode.end?.right, episode.end?.total, episode.end?.summary], [1, 1, 'Gut geübt.']);
  assert.equal(episode.view.summary, 'Gut geübt.');
  assert.equal(w.record.sessions.length, 1);
  assert.equal(w.goals.of(KID).plan.find((s) => s.id === 's-1')?.status, 'done');
  assert.equal(await w.practices.load(KID, 'ibis'), null);
  assert.equal(await w.tool(FinishSessionCommand, { summary: '' }, episode), 'Already finished.');
  assert.equal(w.record.sessions.length, 1);
});

test('a finish whose save fails leaves the conversation open and shows no end screen', async () => {
  const w = ibisWorld();
  const episode = await w.start({ stepId: 's-1' });
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  (await w.practices.load(KID, 'ibis'))!.answer('sol-a1');
  w.commits.failNext = true;
  await assert.rejects(w.tool(FinishSessionCommand, { summary: 'Gut geübt.' }), /disk full/);
  assert.equal(episode.end, null);
});

test('the plan step Ibis ticked off with the end of a practice is news for the next talk', async () => {
  const w = ibisWorld();
  await w.start({ stepId: 's-1' });
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  (await w.practices.load(KID, 'ibis'))!.answer('sol-a1');
  await w.tool(FinishSessionCommand, { summary: 'Gut geübt.' });
  const told = w.events.written.flatMap((x) => x.events.map((e) => e.type));
  assert.ok(told.includes('PlanStepChanged'), told.join(', '));
});
