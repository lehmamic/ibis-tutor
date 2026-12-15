import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { GetNextRoundQuery, type nextRoundArgs } from './GetNextRound.ts';

type Ask = Partial<Record<keyof typeof nextRoundArgs, string | number | boolean>> & { subjectId: string };

const ask = (w: ReturnType<typeof ibisWorld>, input: Ask) =>
  w.as('ibis').send(GetNextRoundQuery, { kidId: KID, ...input } as never);

const ids = (round: Awaited<ReturnType<typeof ask>>) => round.items.map((x) => ('wordId' in x ? x.wordId : x.taskId));

test('the next round of a subject names each item with its method and reason, in order', async () => {
  const w = ibisWorld();
  w.record.content.states = { a1: { box: 1, streak: 0, last: TODAY, missed: true } };
  const round = await ask(w, { subjectId: 'fr', wholeSubject: true });
  assert.deepEqual(ids(round), ['w-a', 'w-b', 'a2', 'b1', 'a1'], 'in the overview what is new comes first');
  assert.deepEqual(round.phases, [
    { topicId: 'tp-a', topic: 'tp-a', phase: 'overview', label: 'Überblick' },
    { topicId: 'tp-b', topic: 'tp-b', phase: 'overview', label: 'Überblick' },
  ]);
  assert.deepEqual(round.items[4], {
    taskId: 'a1',
    topic: 'Familie',
    level: 2,
    kind: 'word',
    question: 'Frage a1',
    method: 'Karteikasten',
    reason: 'again after a mistake',
    phase: 'overview',
    topicId: 'tp-a',
  });
  assert.deepEqual(round.items[0], {
    wordId: 'w-a',
    german: 'die Mutter',
    method: 'Karteikasten',
    reason: 'never practised',
    phase: 'overview',
    topicId: 'tp-a',
  });
  assert.ok(!JSON.stringify(round).includes('sol-'), 'no solutions in the list');
});

test('a step, a goal or a topic narrows the round', async () => {
  const w = ibisWorld();
  assert.deepEqual(ids(await ask(w, { subjectId: 'fr', stepId: 's-1' })).sort(), ['a1', 'a2', 'w-a']);
  assert.deepEqual(ids(await ask(w, { subjectId: 'fr', goalId: 'g-1' })).sort(), ['a1', 'a2', 'w-a']);
  assert.deepEqual(ids(await ask(w, { subjectId: 'fr', topicId: 'tp-b' })).sort(), ['b1', 'w-b']);
  assert.equal((await ask(w, { subjectId: 'fr', limit: 1 })).items.length, 1);
});

test('a topic chosen alone in Halten is mixed with other topics, a goal of that one topic never', async () => {
  const w = ibisWorld();
  const secure = { box: 5, streak: 0, last: TODAY, counted: TODAY };
  w.record.content.states = { a1: secure, a2: secure, 'w-a': secure };
  const alone = ids(await ask(w, { subjectId: 'fr', topicId: 'tp-a' }));
  assert.ok(alone.includes('b1') && alone.includes('w-b'), alone.join());
  const goal = ids(await ask(w, { subjectId: 'fr', goalId: 'g-1' }));
  assert.ok(goal.length && goal.every((id) => ['a1', 'a2', 'w-a'].includes(id)), goal.join());
});

test('a step with wholeSubject brings the whole subject', async () => {
  const w = ibisWorld();
  const round = await ask(w, { subjectId: 'fr', stepId: 's-1', wholeSubject: true });
  assert.deepEqual(ids(round).sort(), ['a1', 'a2', 'b1', 'w-a', 'w-b']);
});

test('an unknown subject or a limit out of range is rejected', async () => {
  const w = ibisWorld();
  await assert.rejects(ask(w, { subjectId: 'de' }));
  await assert.rejects(ask(w, { subjectId: 'fr', limit: 99 }));
});

test('without a choice the app chooses the area and says so; for a sheet the step of today needs enough for a sheet', async () => {
  const w = ibisWorld();
  w.record.content.tasks = [
    ...w.record.content.tasks,
    ...['a3', 'a4', 'a5'].map((id) => ({ ...w.record.content.tasks[0], id })),
  ];
  const round = await ask(w, { subjectId: 'fr', for: 'sheet' });
  assert.deepEqual(round.chosenByApp, { stepId: 's-1' });
  assert.ok(
    ids(round).every((id) => !['b1', 'w-b'].includes(id)),
    ids(round).join(),
  );
  assert.equal((await ask(w, { subjectId: 'fr', wholeSubject: true })).chosenByApp, undefined);
});

test('a flashcards step of today with too few words for a sheet is not chosen, even with many tasks', async () => {
  const w = ibisWorld();
  w.goals.of(KID).plan[0].kind = 'flashcards';
  w.record.content.tasks = [
    ...w.record.content.tasks,
    ...['a3', 'a4', 'a5', 'a6', 'a7', 'a8'].map((id) => ({ ...w.record.content.tasks[0], id })),
  ];
  assert.deepEqual((await ask(w, { subjectId: 'fr', for: 'sheet' })).chosenByApp, { goalId: 'g-1' });
});

test('without a choice the round is for a practice with Ibis: its step of today counts even with too few for a sheet', async () => {
  const w = ibisWorld();
  assert.deepEqual((await ask(w, { subjectId: 'fr' })).chosenByApp, { stepId: 's-1' });
  assert.notDeepEqual((await ask(w, { subjectId: 'fr', for: 'sheet' })).chosenByApp, { stepId: 's-1' });
});

test('a worksheet step of today is the area of a sheet, not of a practice with Ibis', async () => {
  const w = ibisWorld();
  w.goals.of(KID).plan[0].kind = 'worksheet';
  w.record.content.tasks = [
    ...w.record.content.tasks,
    ...['a3', 'a4', 'a5'].map((id) => ({ ...w.record.content.tasks[0], id })),
  ];
  assert.deepEqual((await ask(w, { subjectId: 'fr', for: 'sheet' })).chosenByApp, { stepId: 's-1' });
  assert.notDeepEqual((await ask(w, { subjectId: 'fr' })).chosenByApp, { stepId: 's-1' });
});

test('a topic in Halten for a sheet lists only that topic, as the sheet holds it', async () => {
  const w = ibisWorld();
  const secure = { box: 5, streak: 0, last: TODAY, counted: TODAY };
  w.record.content.states = { a1: secure, a2: secure, 'w-a': secure };
  const sheet = ids(await ask(w, { subjectId: 'fr', topicId: 'tp-a', for: 'sheet' }));
  assert.ok(sheet.length && sheet.every((id) => ['a1', 'a2', 'w-a'].includes(id)), sheet.join());
});

test('the round follows the planned minutes and names how many items fit into them', async () => {
  const w = ibisWorld();
  w.record.content.tasks = Array.from({ length: 40 }, (_, i) => ({ ...w.record.content.tasks[0], id: `m${i}` }));
  w.record.content.words = [];
  const whole = await ask(w, { subjectId: 'fr', wholeSubject: true });
  assert.deepEqual(whole.planned, { minutes: 40, items: 20 }, 'the daily time, a task every 2 minutes');
  assert.equal(whole.items.length, 20);
  const short = await ask(w, { subjectId: 'fr', wholeSubject: true, minutes: 10 });
  assert.deepEqual([short.planned, short.items.length], [{ minutes: 10, items: 5 }, 5]);
  assert.deepEqual((await ask(w, { subjectId: 'fr', stepId: 's-1' })).planned?.minutes, 15, "the step's minutes");
  assert.equal((await ask(w, { subjectId: 'fr', wholeSubject: true, limit: 3 })).items.length, 3);
  assert.deepEqual((await ask(w, { subjectId: 'fr', wholeSubject: true, for: 'sheet' })).planned?.items, 30);
  const test = await ask(w, { subjectId: 'fr', wholeSubject: true, for: 'sheet', test: true, minutes: 20 });
  assert.deepEqual(test.planned, { minutes: 20, items: 10 }, 'a free test sheet by its minutes, as create_worksheet');
});

test('too little material: the round is shorter than planned', async () => {
  const w = ibisWorld();
  const round = await ask(w, { subjectId: 'fr', topicId: 'tp-b', minutes: 60 });
  assert.ok(round.items.length < (round.planned?.items ?? 0), JSON.stringify(round.planned));
});
