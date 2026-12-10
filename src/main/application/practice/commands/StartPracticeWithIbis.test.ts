import assert from 'node:assert/strict';
import { test } from 'node:test';

import { practiceWithPlan } from '../../../../../test/fakes/practice.ts';
import { StartPracticeWithIbisCommand } from './StartPracticeWithIbis.ts';

const KID = 'kim';

const task = { id: 'a1', subject: 'fr', topic: 'Familie', level: 2, kind: 'word', question: ['a1'], solutions: ['x'] };

async function answerOneTask(w: ReturnType<typeof practiceWithPlan>) {
  const practice = (await w.practices.load(KID, 'ibis'))!;
  practice.put(task as never);
  practice.answer('x');
}

test('a practice with Ibis gets the scope, goal and subject of its step and picks no task', async () => {
  const w = practiceWithPlan();
  w.topics.topics.find((t) => t.id === 'tp-a')!.name = 'Unité 2';
  const started = await w.send(StartPracticeWithIbisCommand, { kidId: KID, stepId: 's-1' });
  assert.deepEqual(
    [started.subject, started.step?.id, started.topicIds, started.goalId, started.mode],
    [{ id: 'fr', name: 'Französisch' }, 's-1', ['tp-a'], 'g-1', 'learn'],
  );
  assert.equal(started.topicsText, 'topics "Unité 2"');
  assert.equal(started.scopeText, 'goal "Unité 2", topics "Unité 2"');
  const practice = await w.practices.load(KID, 'ibis');
  assert.deepEqual([practice?.info.kind, practice?.current, practice?.extra.again], ['ibis', null, { stepId: 's-1' }]);
  assert.ok(w.practices.files.has(`${KID}/ibis`));
});

test('a practice test step starts in test mode, without a subject Claude chooses one', async () => {
  const exam = practiceWithPlan('practiceTest');
  assert.equal((await exam.send(StartPracticeWithIbisCommand, { kidId: KID, stepId: 's-1' })).mode, 'test');
  const free = practiceWithPlan();
  const started = await free.send(StartPracticeWithIbisCommand, { kidId: KID });
  assert.deepEqual([started.subject, started.topicIds], [undefined, []]);
  assert.equal((await free.practices.load(KID, 'ibis'))?.info.subjectId, null);
});

test('a scope with nothing to practise is refused, the whole subject is allowed', async () => {
  const w = practiceWithPlan();
  w.topics.topics.push({ ...w.topics.topics[0], id: 'tp-e', name: 'Leer' });
  await assert.rejects(
    w.send(StartPracticeWithIbisCommand, { kidId: KID, topicId: 'tp-e' }),
    /Zu «Leer» gibt es noch nichts zum Üben/,
  );
  const whole = await w.send(StartPracticeWithIbisCommand, { kidId: KID, topicId: 'tp-e', wholeSubject: true });
  assert.deepEqual([whole.topicIds, whole.goalId, whole.scopeText], [[], undefined, 'the whole subject']);
});

test('a new practice with Ibis saves the one before first', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeWithIbisCommand, { kidId: KID, topicId: 'tp-a' });
  await answerOneTask(w);
  await w.send(StartPracticeWithIbisCommand, { kidId: KID, topicId: 'tp-b' });
  assert.equal(w.record.sessions.length, 1);
  assert.deepEqual((await w.practices.load(KID, 'ibis'))?.info.topicIds, ['tp-b']);
});

test('a start with Ibis that fails its checks leaves the practice before open and unsaved', async () => {
  const w = practiceWithPlan();
  await w.send(StartPracticeWithIbisCommand, { kidId: KID, topicId: 'tp-a' });
  await answerOneTask(w);
  await assert.rejects(
    w.send(StartPracticeWithIbisCommand, { kidId: KID, goalId: 'g-1', subjectId: 'ma' }),
    /Lernziel gehört zu einem anderen Fach/,
  );
  assert.equal(w.record.sessions.length, 0);
  assert.equal((await w.practices.load(KID, 'ibis'))?.isDone, false);
});
