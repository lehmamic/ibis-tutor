import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import type { Session } from '../../../domain/kids/types.ts';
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

test('a stumbling block overcome in this practice comes back as a record suggestion with its evidence', async () => {
  const w = ibisWorld();
  const answer = (correct: boolean) => ({
    topic: 'Familie',
    level: 1,
    correct,
    attempts: 1,
    taskId: 'a1',
    ...(correct ? {} : { tag: 'Akzent' }),
  });
  const session = (date: string, tasks: ReturnType<typeof answer>[]) =>
    ({ subject: 'fr', mode: 'tutor', date, total: tasks.length, correct: 0, stars: 0, tasks }) as Session;
  w.record.sessions.push(
    session('2026-12-01T08:00:00.000Z', [answer(false), answer(false)]),
    session('2026-12-02T08:00:00.000Z', [answer(false), answer(true), answer(true), answer(true), answer(true)]),
  );
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  (await w.practices.load(KID, 'ibis'))!.answer('sol-a1');
  const result = await w.tool(FinishSessionCommand, { summary: 'Gut geübt.' });
  const suggestions = episode.end?.suggestions ?? [];
  assert.deepEqual(
    suggestions.map((s) => [s.reason, s.topicId, s.label]),
    [['misconceptionCorrected', 'tp-a', 'Akzent']],
  );
  assert.match(suggestions[0].evidence, /5 right answers in a row/);
  assert.match(result, /suggests learning records.*misconceptionCorrected/);
  assert.deepEqual(
    w.progress.profile.overcomeBlocks,
    ['tp-a:Akzent'],
    'the block cleared by the topic rule is rewarded',
  );
});

test('a tag missed twice is no stumbling block, so it earns no reward for an overcome block', async () => {
  const w = ibisWorld();
  const answer = (correct: boolean) => ({
    topic: 'Familie',
    level: 1,
    correct,
    attempts: 1,
    taskId: 'a1',
    ...(correct ? {} : { tag: 'Akzent' }),
  });
  w.record.sessions.push({
    subject: 'fr',
    mode: 'tutor',
    date: '2026-12-01T08:00:00.000Z',
    total: 6,
    correct: 0,
    stars: 0,
    tasks: [answer(false), answer(false), answer(true), answer(true), answer(true), answer(true)],
  } as Session);
  await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  (await w.practices.load(KID, 'ibis'))!.answer('sol-a1');
  await w.tool(FinishSessionCommand, { summary: 'Gut geübt.' });
  assert.equal(w.progress.profile.overcomeBlocks, undefined);
});
