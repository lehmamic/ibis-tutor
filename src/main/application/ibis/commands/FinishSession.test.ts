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
  const practice = (await w.practices.load(KID, 'ibis'))!;
  practice.answer('sol-a1');
  w.practices.saveAsIs(practice);
  w.commits.failNext = true;
  await assert.rejects(w.tool(FinishSessionCommand, { summary: 'Gut geübt.' }), /disk full/);
  assert.equal(episode.end, null);
  assert.match(await w.tool(FinishSessionCommand, { summary: 'Gut geübt.' }), /Saved/);
  const endAfterRetry = () => episode.end;
  assert.deepEqual([endAfterRetry()?.right, endAfterRetry()?.total], [1, 1]);
});

test('the practice ends for Ibis only after its events are written', async () => {
  const w = ibisWorld();
  const episode = await w.start({ stepId: 's-1' });
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  const endWhenWritten: unknown[] = [];
  const write = w.events.write.bind(w.events);
  w.events.write = async (kidId, events) => {
    endWhenWritten.push(episode.end);
    await write(kidId, events);
  };
  await w.tool(FinishSessionCommand, { summary: 'Gut geübt.' });
  assert.deepEqual(endWhenWritten, [null]);
  assert.notEqual(episode.end, null);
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

test('the note for the parents is saved without its empty parts and never reaches the end screen', async () => {
  const finishWith = async (adultNote: object) => {
    const w = ibisWorld();
    const episode = await w.start();
    await w.tool(ShowTaskCommand, { taskId: 'a1' });
    (await w.practices.load(KID, 'ibis'))!.answer('sol-a1');
    await w.tool(FinishSessionCommand, { summary: 'Gut geübt.', adultNote });
    assert.doesNotMatch(JSON.stringify([episode.view, episode.end]), /Vermutung|Zehner/);
    return w.record.sessions[0].adultNote;
  };
  assert.deepEqual(await finishWith({ misconception: 'Vermutung: der Zehner bleibt stehen', picture: ' ' }), {
    misconception: 'Vermutung: der Zehner bleibt stehen',
  });
  assert.equal(await finishWith({ question: '' }), undefined);
});
