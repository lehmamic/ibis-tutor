import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { practiceWithPlan } from '../../../../../test/fakes/practice.ts';
import { feedbackNote, STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
import { Practice } from '../../../domain/practice/Practice.ts';
import type { PracticeTask } from '../../../domain/practice/types.ts';
import { FinishPracticeCommand } from './FinishPractice.ts';
import { StartPracticeCommand } from './StartPractice.ts';
import { SubmitAnswerCommand } from './SubmitAnswer.ts';

const KID = 'kim';

const task = (id: string, topicId: string): PracticeTask & { topicId: string } => ({
  id,
  subject: 'fr',
  topic: 'Familie',
  level: 2,
  kind: 'word',
  question: [id],
  solutions: ['sol-' + id],
  explain: 'weil ' + id,
  hint: '',
  topicId,
});

test('the screen never holds the solution of an open task', async () => {
  const w = practiceWithPlan();
  const v = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  assert.equal(v?.task?.solution, undefined);
  assert.equal(v?.task?.explain, undefined);
  assert.ok(!JSON.stringify(v).includes('sol-'));
  const retry = (await w.send(SubmitAnswerCommand, { kidId: KID, text: 'nein' })).answer!.view;
  assert.equal(retry.task?.state, 'retry');
  assert.ok(!JSON.stringify(retry).includes('sol-'));
  const shown = (await w.send(SubmitAnswerCommand, { kidId: KID, text: 'nein' })).answer!.view;
  assert.equal(shown.task?.state, 'shown');
  assert.equal(shown.task?.solution, 'sol-' + w.question(v));
});

test('an answer after the task is over counts nothing', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  await w.answer(true);
  const late = await w.send(SubmitAnswerCommand, { kidId: KID, text: 'nein' });
  assert.deepEqual([late.outcome.counted, late.answer?.view.task?.attempts], [false, 1]);
});

test('no practice, no answer', async () => {
  const w = practiceWithPlan();
  await assert.rejects(w.send(SubmitAnswerCommand, { kidId: KID, text: 'x' }), /Keine Übung offen/);
  assert.equal(await w.send(FinishPracticeCommand, { kidId: KID }), null);
});

test('with Ibis: an answer goes only to the practice it was given in', async () => {
  const w = practiceWithPlan();
  const p = Practice.withIbis(KID, {
    mode: 'learn',
    subjectId: 'fr',
    topicIds: [],
    startedAt: '2026-12-07T09:00:00.000Z',
  });
  p.put(task('a1', 'tp-a'));
  w.practices.saveAsIs(p);
  await assert.rejects(
    w.send(SubmitAnswerCommand, { kidId: KID, kind: 'ibis', text: 'sol-a1', startedAt: '2026-12-07T08:00:00.000Z' }),
    /Keine Übung offen/,
  );
  const r = await w.send(SubmitAnswerCommand, {
    kidId: KID,
    kind: 'ibis',
    text: 'sol-a1',
    startedAt: '2026-12-07T09:00:00.000Z',
  });
  assert.deepEqual([r.outcome.ok, r.answer], [true, undefined]);
  w.actor.actor = 'app';
  const end = await w.send(FinishPracticeCommand, {
    kidId: KID,
    kind: 'ibis',
    summary: 'Gut gemacht.',
    startedAt: '2026-12-07T09:00:00.000Z',
  });
  assert.deepEqual(
    [end?.right, end?.total, w.record.sessions[0].mode, w.record.sessions[0].summary],
    [1, 1, 'tutor', 'Gut gemacht.'],
  );
  assert.deepEqual(w.record.content.states, {
    a1: { box: 1, streak: 1, last: TODAY, counted: TODAY, session: p.sessionId },
  });
});

test('the way from school shows once the task is over, not before', async () => {
  const w = practiceWithPlan();
  const v = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  w.workspace.notes.files.set(KID, [feedbackNote({}, { taskId: w.question(v) })]);
  const answer = async () => (await w.send(SubmitAnswerCommand, { kidId: KID, text: 'nein' })).answer!.view.task;
  assert.equal((await answer())?.schoolWay, undefined);
  assert.equal((await answer())?.schoolWay, STEP_WAY);
});
