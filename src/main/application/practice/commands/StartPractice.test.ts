import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { homeworkJob } from '../../../../../test/fakes/homework.ts';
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

test('a topic chosen alone in Halten brings other topics too, a goal of that one topic never', async () => {
  const w = practiceWithPlan();
  const secure = { box: 5, streak: 0, last: TODAY, counted: TODAY };
  w.record.content.states = { a1: secure, a2: secure };
  const alone = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  assert.equal(alone?.total, 4);
  const byGoal = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', goalId: 'g-1' });
  assert.equal(byGoal?.total, 2);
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
  w.settings.maxMinutes = 10;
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

const manyTasks = (w: ReturnType<typeof practiceWithPlan>, n: number) => {
  const [model] = w.record.content.tasks;
  w.record.content.tasks = Array.from({ length: n }, (_, i) => ({
    ...model,
    id: `m${i + 1}`,
    question: [`m${i + 1}`],
  }));
};

test("a practice alone holds as many tasks as fit into the kid's daily time, at the parents' pace", async () => {
  const w = practiceWithPlan();
  manyTasks(w, 40);
  const start = () => w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', wholeSubject: true });
  assert.equal((await start())?.total, 20, '40 minutes, a task every 2 minutes');
  w.settings.amounts = { ...w.settings.amounts, tasksPer10: 2 };
  assert.equal((await start())?.total, 8);
});

test('a step of today sets the time of the practice, and too little material makes the round shorter', async () => {
  const w = practiceWithPlan();
  manyTasks(w, 40);
  w.goals.of(KID).plan[0].date = TODAY;
  w.goals.of(KID).plan[0].minutes = 30;
  assert.equal((await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed' }))?.total, 15);
  manyTasks(w, 5);
  assert.equal((await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed' }))?.total, 5);
});

test('a step whose tasks all belong to the open homework is not chosen, another topic is practised', async () => {
  const w = practiceWithPlan();
  w.goals.of(KID).plan[0].date = TODAY;
  w.record.content.tasks = w.record.content.tasks.map((t) =>
    t.topicId === 'tp-a' ? { ...t, question: ['3 + 4 = ?'] } : t,
  );
  w.jobs.files.set('job-hw', homeworkJob(['3 + 4 =']));
  const v = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed' });
  assert.equal(v?.total, 2);
  assert.match(w.question(v), /^b/);
});

test('a flashcard practice takes a word a minute', async () => {
  const w = practiceWithPlan();
  w.record.content = {
    ...w.record.content,
    words: Array.from({ length: 50 }, (_, i) => ({ id: `w${i}`, subject: 'fr', question: `q${i}`, answer: `a${i}` })),
  };
  w.settings.maxMinutes = 25;
  assert.equal((await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'flashcards' }))?.total, 25);
});

const startAlone = async (w: ReturnType<typeof practiceWithPlan>, ask: Record<string, unknown> = {}) => {
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', ...ask });
  const { stepId, goalId, topicIds } = (await w.practices.load(KID, 'alone'))!.info;
  return { stepId, goalId, topicIds };
};

const longAgo = (w: ReturnType<typeof practiceWithPlan>) => {
  for (const t of w.topics.topics) t.created = '2026-01-01';
};

test('without a choice the app takes the plan step of today, else the next exam with gaps', async () => {
  const w = practiceWithPlan();
  w.goals.of(KID).plan[0].date = w.deps.clock.today();
  assert.deepEqual(await startAlone(w), { stepId: 's-1', goalId: 'g-1', topicIds: ['tp-a'] });
  const exam = practiceWithPlan();
  longAgo(exam);
  Object.assign(exam.goals.of(KID).goals[0], { kind: 'exam', targetDate: '2099-01-01' });
  assert.deepEqual(await startAlone(exam), { stepId: undefined, goalId: 'g-1', topicIds: ['tp-a'] });
  exam.record.content.states = {
    a1: { box: 1, streak: 1, last: '2026-01-01' },
    a2: { box: 1, streak: 1, last: '2026-01-01' },
  };
  assert.deepEqual(
    await startAlone(exam),
    { stepId: undefined, goalId: undefined, topicIds: ['tp-a'] },
    'no gaps left: the topic just practised is the current one',
  );
});

test('without a step or exam the app takes the current topic, else a topic the mission names', async () => {
  const w = practiceWithPlan();
  longAgo(w);
  w.topics.topics.find((t) => t.id === 'tp-b')!.created = w.deps.clock.today();
  assert.deepEqual((await startAlone(w)).topicIds, ['tp-b']);
  const m = practiceWithPlan();
  longAgo(m);
  m.topics.topics.find((t) => t.id === 'tp-b')!.name = 'Zahlen';
  m.workspace.missions.files.set(KID, {
    fr: {
      why: 'Einkaufen in Paris.',
      success: ['Ich kann Zahlen sagen.'],
      notNow: [],
      frame: [],
      confirmedBy: 'kid',
      updated: '2026-12-01',
    },
  });
  assert.deepEqual((await startAlone(m)).topicIds, ['tp-b']);
  m.topics.topics.find((t) => t.id === 'tp-b')!.name = ' ';
  assert.deepEqual((await startAlone(m)).topicIds, [], 'a blank topic name is in no mission line');
});

test('what the kid chooses always wins over the area the app would take', async () => {
  const w = practiceWithPlan();
  w.goals.of(KID).plan[0].date = w.deps.clock.today();
  assert.deepEqual((await startAlone(w, { topicId: 'tp-b' })).topicIds, ['tp-b']);
  assert.deepEqual((await startAlone(w, { wholeSubject: true })).topicIds, []);
});
