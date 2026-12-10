import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisTask } from '../../../../../test/fakes/ibis.ts';
import { practiceWithPlan } from '../../../../../test/fakes/practice.ts';
import { Practice } from '../../../domain/practice/Practice.ts';
import { eventText } from '../../../infrastructure/events/eventText.ts';
import { FinishPracticeCommand } from './FinishPractice.ts';
import { NextTaskCommand } from './NextTask.ts';
import { StartPracticeCommand } from './StartPractice.ts';
import { SubmitAnswerCommand } from './SubmitAnswer.ts';

const KID = 'kim';

test('the end counts only what the practice counted: stars sent by the window have no effect', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  await w.answer(true);
  await w.send(NextTaskCommand, { kidId: KID });
  await w.answer(false);
  const end = await w.send(FinishPracticeCommand, { kidId: KID, stars: 500, correct: 2, total: 2 } as never);
  assert.deepEqual([end?.right, end?.total, end?.stars], [1, 2, 15]);
  assert.deepEqual(
    [w.record.sessions[0].stars, w.record.sessions[0].correct, w.record.sessions[0].topicId],
    [15, 1, 'tp-a'],
  );
  assert.deepEqual([w.progress.profile.stars, w.progress.profile.streak, w.progress.profile.lastDay], [15, 1, TODAY]);
  assert.ok(!w.practices.memory.size && !w.practices.files.size);
  assert.deepEqual(w.raised().map(eventText), [
    'Kid practised alone: 1 of 2 right (mixed, Französisch, topics "tp-a").',
  ]);
});

test('a step is ticked off only after a full round, and only when it can be done alone', async () => {
  const half = practiceWithPlan();
  await half.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', stepId: 's-1' });
  await half.answer(true);
  const left = await half.send(FinishPracticeCommand, { kidId: KID });
  assert.deepEqual([left?.right, left?.total], [1, 1]);
  assert.equal(half.goals.of(KID).plan[0].status, 'open');
  assert.equal(half.record.sessions[0].stepId, undefined);

  const full = practiceWithPlan();
  await full.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', stepId: 's-1' });
  await full.answer(true);
  await full.send(NextTaskCommand, { kidId: KID });
  await full.answer(true);
  await full.send(FinishPracticeCommand, { kidId: KID });
  assert.deepEqual(
    [full.goals.of(KID).plan[0].status, full.goals.of(KID).plan[0].result],
    ['done', { right: 2, total: 2 }],
  );
  assert.equal(full.record.sessions[0].stepId, 's-1');

  const ibisOnly = practiceWithPlan('talk');
  await ibisOnly.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', stepId: 's-1' });
  await ibisOnly.answer(true);
  await ibisOnly.send(NextTaskCommand, { kidId: KID });
  await ibisOnly.answer(true);
  await ibisOnly.send(FinishPracticeCommand, { kidId: KID });
  assert.equal(ibisOnly.goals.of(KID).plan[0].status, 'open');
});

test('a goal that went to another subject meanwhile is left out of the session', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', goalId: 'g-1' });
  await w.answer(true);
  const files = w.goals.of(KID);
  w.goals.seed(KID, { ...files, goals: files.goals.map((g) => (g.id === 'g-1' ? { ...g, subject: 'ma' } : g)) });
  await w.send(FinishPracticeCommand, { kidId: KID });
  assert.equal(w.record.sessions[0].goalId, undefined);
});

test('mixed: the level of the subject follows, one step at a time', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', wholeSubject: true });
  await w.answer(true);
  await w.send(NextTaskCommand, { kidId: KID });
  const up = await w.answer(true);
  assert.equal(up.outcome.levelChange, 'up');
  await w.send(FinishPracticeCommand, { kidId: KID });
  assert.equal(w.record.content.subjects[0].level, 3);
});

test('flashcards: the boxes follow the answers, in order', async () => {
  const w = practiceWithPlan();
  w.record.content.words = [{ id: 'w1', subject: 'fr', question: 'die Mutter', answer: 'la mère' }];
  w.record.content.cards = { w1: { box: 2, last: '2026-11-01' }, other: { box: 4, last: '2026-11-01' } };
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'flashcards' });
  await w.send(SubmitAnswerCommand, { kidId: KID, text: 'la mere' });
  await w.send(SubmitAnswerCommand, { kidId: KID, text: 'la mère' });
  const again = await w.send(NextTaskCommand, { kidId: KID });
  assert.equal(again.task?.state, 'ask');
  await w.send(SubmitAnswerCommand, { kidId: KID, text: 'la mère' });
  await w.send(FinishPracticeCommand, { kidId: KID });
  assert.deepEqual(w.record.content.cards, { w1: { box: 1, last: TODAY }, other: { box: 4, last: '2026-11-01' } });
});

test('practices a crash left open, alone and with Ibis, are saved as recovered at the next start', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', stepId: 's-1' });
  await w.answer(true);
  await w.send(NextTaskCommand, { kidId: KID });
  const withIbis = Practice.withIbis(KID, {
    mode: 'learn',
    subjectId: 'fr',
    topicIds: [],
    startedAt: '2026-12-07T09:00:00.000Z',
  });
  withIbis.put(ibisTask('a1', 'tp-a'));
  withIbis.answer('sol-a1');
  w.practices.saveAsIs(withIbis);
  w.practices.crash();
  w.actor.actor = 'app';
  assert.ok(await w.send(FinishPracticeCommand, { kidId: KID, kind: 'ibis', recovered: true }));
  assert.ok(await w.send(FinishPracticeCommand, { kidId: KID, kind: 'alone', recovered: true }));
  assert.equal(w.practices.files.size, 0);
  assert.equal(w.record.sessions.length, 2);
  assert.equal(w.goals.of(KID).plan.find((s) => s.id === 's-1')?.status, 'open');
});

test('recovering without an open practice changes nothing, so a second start saves no copy', async () => {
  const w = practiceWithPlan();
  w.actor.actor = 'app';
  const plan = structuredClone(w.goals.of(KID));
  assert.equal(await w.send(FinishPracticeCommand, { kidId: KID, kind: 'alone', recovered: true }), null);
  assert.equal(await w.send(FinishPracticeCommand, { kidId: KID, kind: 'ibis', recovered: true }), null);
  assert.deepEqual(w.goals.of(KID), plan);
  assert.equal(w.record.sessions.length, 0);
});

test('a practice end that fails after counting saves no session and no flashcards', async () => {
  const w = practiceWithPlan();
  w.record.content.words = [{ id: 'w1', subject: 'fr', question: 'die Mutter', answer: 'la mère' }];
  w.record.content.cards = { w1: { box: 2, last: '2026-11-01' } };
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'flashcards' });
  await w.send(SubmitAnswerCommand, { kidId: KID, text: 'la mère' });
  const finish = Practice.prototype.finish;
  Practice.prototype.finish = () => {
    throw new Error('disk full');
  };
  try {
    await assert.rejects(w.send(FinishPracticeCommand, { kidId: KID }), /disk full/);
  } finally {
    Practice.prototype.finish = finish;
  }
  assert.equal(w.record.sessions.length, 0);
  assert.deepEqual(w.record.content.cards, { w1: { box: 2, last: '2026-11-01' } });
  assert.equal(w.progress.profile.stars, 0);
});
