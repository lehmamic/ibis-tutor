import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { jobMediator, waitingJob } from '../../../../../test/fakes/practice.ts';
import { feedbackNote, STEP_QUESTION, STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
import { sourceJob } from '../../../../../test/fakes/sources.ts';
import { topic } from '../../../../../test/fakes/topics.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import type { Task, Word } from '../../../domain/content/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { DEFAULT_AGE } from '../../../domain/kids/KidProfile.ts';
import type { Profile, Session } from '../../../domain/kids/types.ts';
import { agentWording } from '../../../infrastructure/agents/shared/agentWording.ts';
import { GetExercisesPromptQuery } from './GetExercisesPrompt.ts';

const KID = 'kim';

const word = (id: string, subject: string, topicId?: string): Word => ({
  id,
  subject,
  question: 'q-' + id,
  answer: 'a-' + id,
  ...(topicId ? { topicId } : {}),
});
const task = (id: string, subject: string, topicId?: string): Task =>
  ({
    id,
    subject,
    topic: 't',
    level: 1,
    kind: 'word',
    question: ['q-' + id],
    solutions: [],
    explain: '',
    hint: '',
    ...(topicId ? { topicId } : {}),
  }) as Task;

function world(job: Parameters<typeof jobMediator>[0]) {
  const w = jobMediator({ status: 'running', kind: 'exercises', file: '', ...job });
  w.topics.topics.push(topic('tp-old', 'fr', { mergedInto: 'tp-a' }));
  w.content.repository.words.push(
    word('w1', 'fr', 'tp-a'),
    word('w2', 'fr', 'tp-old'),
    word('w3', 'fr', 'tp-b'),
    word('w4', 'ma'),
  );
  w.content.repository.tasks.push(task('t1', 'fr', 'tp-a'), task('t2', 'fr', 'tp-b'));
  const ask = () => w.mediator.send(GetExercisesPromptQuery, { kidId: KID, jobId: 'job-1' });
  return { ...w, ask };
}

test('the exercises prompt takes words and tasks of the subject and of the topic, merged topics included', async () => {
  const w = world({ topicId: 'tp-old' });
  w.profiles.files.set(KID, { id: KID, age: 9 } as Profile);
  const prompt = await w.ask();
  assert.equal(prompt.age, 9);
  assert.equal(prompt.subject, 'Französisch');
  assert.equal(prompt.topic, 'tp-a');
  assert.deepEqual(prompt.words, [
    ['q-w1', 'a-w1'],
    ['q-w2', 'a-w2'],
  ]);
  assert.deepEqual(prompt.earlierTasks, [['q-t1']]);
});

test('without a topic the prompt takes the whole subject, and the age defaults', async () => {
  const w = world({});
  w.profiles.files.set(KID, { id: KID } as Profile);
  const prompt = await w.ask();
  assert.equal(prompt.age, DEFAULT_AGE);
  assert.equal(prompt.topic, undefined);
  assert.deepEqual(
    prompt.words.map(([q]) => q),
    ['q-w1', 'q-w2', 'q-w3'],
  );
  assert.deepEqual(prompt.stumblingBlocks, []);
});

const answer = (wordId: string, date: string, tag: string) => ({
  subject: 'fr',
  mode: 'mixed',
  date: `${date}T08:00:00.000Z`,
  total: 1,
  correct: 0,
  stars: 0,
  tasks: [{ topic: 't', level: 1, correct: false, attempts: 1, tag, wordId }],
});

function withBlocks(job: Parameters<typeof jobMediator>[0]) {
  const w = world(job);
  w.profiles.files.set(KID, { id: KID, age: 10 } as Profile);
  w.jobs.files.set(
    'job-2',
    waitingJob('job-2', { status: 'approved', topicId: 'tp-old', result: { stumblingBlocks: ['Akzent'] } as never }),
  );
  const yesterday = addDays(TODAY, -1);
  w.sessions.saved.push(
    ...([
      answer('w2', yesterday, 'Plural'),
      answer('w2', yesterday, 'Plural'),
      answer('w2', TODAY, 'Plural'),
      answer('w3', yesterday, 'fremd'),
      answer('w3', yesterday, 'fremd'),
      answer('w3', TODAY, 'fremd'),
    ] as Session[]),
  );
  const practised = { box: 1, streak: 0, last: TODAY };
  const consolidate = () => {
    w.record.content.states = { w1: practised, w2: practised, t1: practised };
  };
  return { ...w, consolidate };
}

test('the stumbling blocks of the topic steer the exercises only in the consolidate phase', async () => {
  const w = withBlocks({ topicId: 'tp-a' });
  assert.deepEqual((await w.ask()).stumblingBlocks, [], 'the overview shows the whole topic first');
  w.consolidate();
  assert.deepEqual((await w.ask()).stumblingBlocks, ['Plural', 'Akzent'], 'blocks of other topics stay out');
});

test('a job for the whole subject takes the blocks of its topics in the consolidate phase', async () => {
  const w = withBlocks({});
  w.consolidate();
  assert.deepEqual((await w.ask()).stumblingBlocks, ['Plural', 'Akzent']);
});

test('a subject or topic that is gone fails with a message for the kid', async () => {
  const gone = (e: unknown, message: string) => e instanceof KidError && e.message === message;
  await assert.rejects(world({ subjectId: 'xx' }).ask(), (e) => gone(e, 'Das Fach gibt es nicht mehr.'));
  await assert.rejects(world({ topicId: 'tp-zz' }).ask(), (e) => gone(e, 'Das Thema gibt es nicht mehr.'));
});

test('approved finds of the topic go into the prompt as summaries; waiting and rejected ones never', async () => {
  const w = world({ topicId: 'tp-a' });
  w.profiles.files.set(KID, { id: KID, age: 10 } as Profile);
  const place = { subjectId: 'fr', topicId: 'tp-old' };
  w.jobs.files.set('job-2', sourceJob('job-2', { ...place, status: 'approved', title: 'Plural' }));
  w.jobs.files.set('job-3', sourceJob('job-3', { ...place, status: 'waiting' }));
  w.jobs.files.set('job-4', sourceJob('job-4', { ...place, status: 'rejected' }));
  w.jobs.files.set('job-5', sourceJob('job-5', { subjectId: 'fr', topicId: 'tp-b', status: 'approved' }));
  const prompt = await w.ask();
  assert.deepEqual(prompt.sources, [{ title: 'Plural', summary: 'Erklärt Brüche mit Kreisen und Streifen.' }]);
  assert.ok(!JSON.stringify(prompt).includes('https://'));
  const whole = world({});
  whole.profiles.files.set(KID, { id: KID } as Profile);
  assert.deepEqual((await whole.ask()).sources, []);
});

test('new exercises follow the way from school, the wished level and what was unclear', async () => {
  const w = world({ topicId: 'tp-a' });
  w.profiles.files.set(KID, { id: KID } as Profile);
  const created = `${TODAY}T08:00:00.000Z`;
  w.workspace.notes.files.set(KID, [
    feedbackNote({ topicId: 'tp-old' }, { question: STEP_QUESTION }),
    feedbackNote({ id: 'n-2', topicId: 'tp-a', created }, { reason: 'tooHard', level: 3 }),
    feedbackNote({ id: 'n-3', topicId: 'tp-a', text: 'Was ist ein Schritt?' }, { reason: 'unclear', question: 'q' }),
    feedbackNote({ id: 'n-4', topicId: 'tp-b', text: 'other' }, { reason: 'unclear' }),
  ]);
  const prompt = await w.ask();
  assert.deepEqual(prompt.schoolWays, [{ topicId: 'tp-a', topic: 'tp-a', way: STEP_WAY, question: STEP_QUESTION }]);
  assert.deepEqual(prompt.difficulty, { wish: 'easier', level: 3 });
  assert.deepEqual(prompt.unclear, [{ question: 'q', text: 'Was ist ein Schritt?' }]);
});

test('without feedback the prompt names none of it', async () => {
  const w = world({ topicId: 'tp-a' });
  w.profiles.files.set(KID, { id: KID } as Profile);
  const prompt = await w.ask();
  for (const key of ['schoolWays', 'difficulty', 'unclear']) assert.equal(key in prompt, false, key);
});

test('exercises from a homework bring its questions and the rule; others stay as they were', async () => {
  const w = world({ topicId: 'tp-a', homeworkJobId: 'job-hw' });
  w.profiles.files.set(KID, { id: KID } as Profile);
  w.jobs.files.set('job-hw', homeworkJob(['3.4 + 2.75 =']));
  const prompt = await w.ask();
  assert.deepEqual(prompt.homework, ['3.4 + 2.75 =']);
  assert.match(prompt.order(agentWording), /never with the same numbers/);

  const plain = world({ topicId: 'tp-a' });
  plain.profiles.files.set(KID, { id: KID } as Profile);
  plain.jobs.files.set('job-hw', homeworkJob(['3.4 + 2.75 =']));
  const without = await plain.ask();
  assert.ok(!('homework' in without));
  assert.doesNotMatch(without.order(agentWording), /homework/);
});
