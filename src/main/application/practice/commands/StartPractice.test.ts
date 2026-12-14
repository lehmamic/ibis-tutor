import assert from 'node:assert/strict';
import { test } from 'node:test';

import { practiceWithPlan } from '../../../../../test/fakes/practice.ts';
import { FinishPracticeCommand } from './FinishPractice.ts';
import { NextTaskCommand } from './NextTask.ts';
import { StartPracticeCommand } from './StartPractice.ts';
import { SubmitAnswerCommand } from './SubmitAnswer.ts';

const KID = 'kim';

test('a practice alone takes its tasks only from the scope', async () => {
  const w = practiceWithPlan();
  const v = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  assert.equal(v?.total, 2);
  const seen = [w.question(v)];
  await w.answer(true);
  seen.push(w.question(await w.send(NextTaskCommand, { kidId: KID })));
  assert.deepEqual(seen.sort(), ['a1', 'a2']);
  const whole = await w.send(StartPracticeCommand, {
    kidId: KID,
    subjectId: 'fr',
    mode: 'mixed',
    topicId: 'tp-a',
    wholeSubject: true,
  });
  assert.equal(whole?.total, 4);
});

test("a practice of a goal with a limit takes only what the limit holds, the step's too", async () => {
  const w = practiceWithPlan();
  w.record.content.tasks = w.record.content.tasks.map((t) => (t.id === 'a2' ? { ...t, materialId: 'm-1' } : t));
  w.goals.of(KID).goals[0].scope.limit = { text: 'nur Blatt 1', materialIds: ['m-1'] };
  const byGoal = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', goalId: 'g-1' });
  assert.deepEqual([byGoal?.total, w.question(byGoal)], [1, 'a2']);
  const byStep = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', stepId: 's-1' });
  assert.deepEqual([byStep?.total, w.question(byStep)], [1, 'a2']);
  w.goals.of(KID).goals[0].scope.limit = { text: 'nur Wörter', kinds: ['words'] };
  assert.equal(
    await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', goalId: 'g-1' }),
    null,
    'never widened to the topic by itself',
  );
});

test('mixed practice of a flashcards step brings its tasks, with or without words', async () => {
  for (const words of [[], [{ id: 'w1', subject: 'fr', question: 'q1', answer: 'sol-q1', topicId: 'tp-a' }]]) {
    const w = practiceWithPlan('flashcards');
    w.record.content = { ...w.record.content, words };
    await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', stepId: 's-1' });
    const state = (await w.practices.load(KID, 'alone'))!.toState();
    const ids = [state.current?.task.id, ...(state.queue ?? []).map((t) => t.id)];
    assert.deepEqual(ids, ['a1', 'a2']);
  }
});

test('a scope with nothing to practise starts nothing, a step of another subject fails', async () => {
  const w = practiceWithPlan();
  assert.equal(await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'flashcards' }), null);
  await assert.rejects(
    w.send(StartPracticeCommand, { kidId: KID, subjectId: 'ma', mode: 'mixed', stepId: 's-1' }),
    /Schritt gibt es nicht mehr/,
  );
});

test('a practice alone a crash left is saved at the next start, without ticking the step', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', stepId: 's-1' });
  await w.answer(true);
  await w.send(NextTaskCommand, { kidId: KID });
  await w.answer(true);
  w.practices.crash();
  w.actor.actor = 'app';
  const saved = await w.send(FinishPracticeCommand, { kidId: KID, recovered: true });
  assert.deepEqual([saved?.right, saved?.total], [2, 2]);
  assert.equal(w.goals.of(KID).plan[0].status, 'open');
  assert.equal(w.practices.files.size, 0);
});

test('a new practice alone saves the one before first', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  await w.answer(true);
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-b' });
  assert.equal(w.record.sessions.length, 1);
});

test('a start that fails its checks leaves the practice before open and unsaved', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  await w.answer(true);
  await assert.rejects(
    w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', stepId: 's-gone' }),
    /Schritt gibt es nicht mehr/,
  );
  assert.equal(w.record.sessions.length, 0);
  assert.ok(w.practices.files.has(`${KID}/alone`));
  w.practices.crash();
  assert.equal((await w.practices.load(KID, 'alone'))?.isDone, false);
});

test('a new flashcard practice does not offer again the words the open one just answered', async () => {
  const w = practiceWithPlan();
  const words = Array.from({ length: 11 }, (_, i) => ({
    id: `w${i + 1}`,
    subject: 'fr',
    question: `q${i + 1}`,
    answer: `sol-q${i + 1}`,
  }));
  w.record.content = { ...w.record.content, words };
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'flashcards' });
  const first = (await w.practices.load(KID, 'alone'))!.current!.task.wordId!;
  await w.send(SubmitAnswerCommand, { kidId: KID, text: `sol-q${first.slice(1)}` });
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'flashcards' });
  const state = (await w.practices.load(KID, 'alone'))!.toState();
  const offered = [state.current?.task.wordId, ...(state.queue ?? []).map((t) => t.wordId)];
  assert.equal(offered.length, 10);
  assert.ok(!offered.includes(first), `${first} was answered right a moment ago`);
  assert.deepEqual([w.record.content.states[first]?.box, w.record.content.states[first]?.streak], [1, 1]);
});
