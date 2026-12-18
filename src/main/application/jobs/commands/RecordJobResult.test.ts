import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { jobMediator, waitingJob } from '../../../../../test/fakes/practice.ts';
import { NUMBER_LINE } from '../../../../../test/fakes/representations.ts';
import { eventText } from '../../../application/conversation/eventText.ts';
import { DecideJobCommand } from './DecideJob.ts';
import { MATH_NOT_CHECKED, ONLY_HOMEWORK, RecordJobResultCommand } from './RecordJobResult.ts';

const KID = 'kim';
const RESULT = waitingJob('job-1').result!;

type Answer = { title?: string; reading?: Record<string, unknown>; result?: Record<string, unknown>; pages?: number };

function running(job: Parameters<typeof jobMediator>[0] = {}) {
  const w = jobMediator({ status: 'running', result: undefined, ...job });
  w.actor.actor = 'app';
  const record = ({ title, reading, result = RESULT, pages = 1 }: Answer = {}) =>
    w.mediator.send(RecordJobResultCommand, {
      kidId: KID,
      jobId: 'job-1',
      answer: { ...result, title, ...reading },
      pages,
    });
  return { ...w, record };
}

test('read material waits for the parents, and Ibis hears what came', async () => {
  const w = running();
  assert.equal(await w.record({ title: 'Unité 3', reading: { subject: 'fr', topics: [' Familie ', ''] } }), true);
  assert.deepEqual(
    [w.job().status, w.job().title, w.job().subject, w.job().topics, w.job().result?.tasks.length],
    ['waiting', 'Unité 3', 'Französisch', ['Familie'], 1],
  );
  assert.equal(w.raised().length, 1);
  assert.match(eventText(w.raised()[0])!, /Unité 3/);
  assert.equal(await w.record(), false);
});

test("Claude's answer places the material: a known topic by id or name, a goal, else a suggested name", async () => {
  const byId = running();
  await byId.record({ reading: { subject: 'fr', topic: 'tp-b', goalId: 'g-1' } });
  assert.deepEqual([byId.job().topicId, byId.job().suggestedTopic, byId.job().goalId], ['tp-b', 'tp-b', 'g-1']);

  const byName = running();
  await byName.record({ reading: { subject: 'fr', suggestedTopic: 'TP-A' } });
  assert.equal(byName.job().topicId, 'tp-a');

  const fresh = running();
  await fresh.record({ reading: { subject: 'fr', suggestedTopic: 'Zahlen', goalId: 'g-9' } });
  assert.deepEqual(
    [fresh.job().topicId, fresh.job().suggestedTopic, fresh.job().goalId],
    [undefined, 'Zahlen', undefined],
  );

  const unknown = running();
  await unknown.record({ reading: { subject: 'musik', suggestedSubject: 'Musik' } });
  assert.deepEqual([unknown.job().subjectId, unknown.job().suggestedSubject], ['', 'Musik']);
});

test('a topic the kid chose stays, and a merged topic is followed', async () => {
  const chosen = running({ chosen: 'topic', topicId: 'tp-b' });
  await chosen.record({ reading: { subject: 'fr', topic: 'tp-a' } });
  assert.equal(chosen.job().topicId, 'tp-b');

  const merged = running({ chosen: 'topic', topicId: 'tp-old' });
  merged.topics.topics.push({
    id: 'tp-old',
    subject: 'fr',
    name: 'Alt',
    status: 'active',
    created: '',
    mergedInto: 'tp-a',
  });
  await merged.record({ reading: { subject: 'fr' } });
  assert.equal(merged.job().topicId, 'tp-a');
});

test('exercises wait without a word to Ibis', async () => {
  const w = running({ kind: 'exercises', topicId: 'tp-a' });
  await w.record({ title: 'anders' });
  assert.deepEqual([w.job().status, w.job().title, w.job().topicId], ['waiting', 'Unité 2', 'tp-a']);
  assert.deepEqual(w.raised(), []);
});

test("the adults' own material waits for ApproveJob, without MaterialRead", async () => {
  const w = running();
  w.mode.adults = true;
  w.mode.adultProfile = KID;
  await w.record({ reading: { subject: 'fr', topic: 'tp-a' } });
  assert.equal(w.job().status, 'waiting');
  assert.ok(w.job().result);
  assert.deepEqual([...w.content.words, ...w.content.tasks], []);
  assert.deepEqual(w.raised(), []);

  const kid = running();
  kid.mode.adults = true;
  kid.mode.adultProfile = 'someone-else';
  await kid.record();
  assert.equal(kid.job().status, 'waiting');
  assert.deepEqual(
    kid.raised().map((e) => [e.type, (e as { adults?: boolean }).adults]),
    [['MaterialRead', true]],
  );
});

test('a job that is gone (a deleted profile) writes nothing', async () => {
  const w = running();
  w.jobs.files.delete('job-1');
  assert.equal(await w.record(), false);
  assert.equal(w.jobs.files.size, 0);
  assert.deepEqual(w.raised(), []);
});

test("the command cleans Claude's raw answer itself: junk fields, too many words, long titles and fields", async () => {
  const w = running();
  const words = Array.from({ length: 450 }, (_, i) => ({ question: 'w' + i, answer: 'a' + i, extra: true }));
  await w.record({
    title: 'T'.repeat(300),
    reading: { subject: 'fr', suggestedTopic: 'Z'.repeat(200), topics: Array.from({ length: 30 }, () => 'x') },
    result: { summary: 'S'.repeat(900), kind: 'nonsense', words, tasks: 'not a list', junk: { deep: 1 } },
  });
  const job = w.job();
  assert.equal(job.title?.length, 120);
  assert.equal(job.result?.summary.length, 400);
  assert.equal(job.result?.kind, 'textbook');
  assert.equal(job.result?.words.length, 200);
  assert.deepEqual(job.result?.tasks, []);
  assert.ok(!('junk' in job.result!));
  assert.ok(!('extra' in job.result!.words[0]));
  assert.ok((job.suggestedTopic?.length ?? 0) <= 60);
  assert.ok((job.topics?.length ?? 0) <= 8);
});

test("text fields Claude sends as something else than text are dropped, not stored as '[object Object]'", async () => {
  const w = running();
  await w.record({
    title: { text: 'Unité 3' } as unknown as string,
    reading: { subject: 'fr', suggestedTopic: { name: 'Zahlen' }, topics: ['Familie', { x: 1 }, 7] },
  });
  const job = w.job();
  assert.ok(!job.title?.includes('[object'));
  assert.equal(job.suggestedTopic, undefined);
  assert.deepEqual(job.topics, ['Familie']);
});

test('the limits grow with the pages Claude read, up to the page cap', async () => {
  const words = Array.from({ length: 450 }, (_, i) => ({ question: 'w' + i, answer: 'a' + i }));
  const three = running();
  await three.record({ reading: { subject: 'fr' }, result: { words }, pages: 3 });
  assert.equal(three.job().result?.words.length, 450);
  const tooMany = running();
  await assert.rejects(tooMany.record({ reading: { subject: 'fr' }, result: { words }, pages: 999 }));
  assert.equal(tooMany.job().status, 'running');
});

const sum = { kind: 'number', question: ['3 · 4'], solutions: ['12'], level: 1, topic: 'Malnehmen' };
const checked = { ...sum, check: { way: 'reverse', result: '12' } };

test('maths without a check is refused, also in a subject that is still to be made and in new exercises', async () => {
  const known = running();
  known.subjects.subjects = [...known.subjects.subjects, { ...known.subjects.subjects[0], id: 'ma', name: 'Mathe' }];
  await known.record({ reading: { subject: 'ma' }, result: { tasks: [sum, checked] } });
  assert.deepEqual([known.job().result?.tasks.length, known.job().result?.refused], [1, 1]);

  const fresh = running();
  await fresh.record({ reading: { suggestedSubject: 'Mathematik' }, result: { tasks: [sum, checked] } });
  assert.deepEqual([fresh.job().result?.tasks.length, fresh.job().result?.refused], [1, 1]);

  const exercises = running({ kind: 'exercises', subjectId: 'ma', subject: 'Mathe', topicId: 'tp-a' });
  await exercises.record({ result: { tasks: [sum, checked] } });
  assert.deepEqual([exercises.job().result?.tasks.length, exercises.job().result?.refused], [1, 1]);
});

test('when nothing is left after the refusal, the job is not read but fails with a message', async () => {
  const w = running();
  const record = w.record({ reading: { suggestedSubject: 'Mathe' }, result: { tasks: [sum] } });
  await assert.rejects(record, { message: MATH_NOT_CHECKED });
  assert.equal(w.job().status, 'running');

  const withWords = running();
  const words = [{ question: 'der Nenner', answer: 'die Zahl unten' }];
  await withWords.record({ reading: { suggestedSubject: 'Mathe' }, result: { tasks: [sum], words } });
  assert.equal(withWords.job().status, 'waiting');
});

test('a new template waits with its crop until the material is approved; then the library offers it', async () => {
  const w = running({
    run: {
      startedAt: '',
      step: 'reading',
      stepStartedAt: '',
      pages: 1,
      files: [{ file: 'a.jpg', state: 'read' }],
      steps: [],
    },
  });
  const drawn = {
    ...sum,
    kind: 'number',
    question: ['Wo ist 40?'],
    solutions: ['40'],
    check: { way: 'reverse', result: '40' },
    original: { file: 'a.jpg', box: { x: 0, y: 0.3, w: 1, h: 0.2 } },
    representation: {
      template: NUMBER_LINE,
      values: { to: 40 },
      new: { description: 'Linie mit Zahlen', keywords: ['Zahlenstrahl'] },
    },
  };
  await w.record({
    reading: { subject: 'fr' },
    result: { tasks: [drawn, { ...drawn, representation: { use: { id: 'rt-x', version: 1 }, values: {} } }] },
  });
  const task = w.job().result!.tasks[0];
  assert.deepEqual(task.representation?.source, { id: 'rt-1', version: 1 });
  assert.equal(task.original, 'job-1-0.png');
  assert.equal(w.job().result!.tasks[1].representation, undefined, 'an unknown template falls back to the crop');
  assert.deepEqual(w.images.cropped.length, 2);
  assert.deepEqual(
    w.job().result?.templates?.map((t) => [t.id, t.version]),
    [['rt-1', 1]],
  );
  assert.deepEqual((await w.library.read()).search(['zahlenstrahl']), [], 'not reusable before approval');

  w.actor.actor = 'kid';
  w.actor.parentsOpen = true;
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId: 'job-1', approve: true });
  assert.equal((await w.library.read()).search(['zahlenstrahl'])[0]?.id, 'rt-1');
});

test('a rejected material drops its new templates', async () => {
  const w = running({
    run: {
      startedAt: '',
      step: 'reading',
      stepStartedAt: '',
      pages: 1,
      files: [{ file: 'a.jpg', state: 'read' }],
      steps: [],
    },
  });
  const drawn = {
    ...checked,
    representation: { template: NUMBER_LINE, values: { to: 40 }, new: { description: 'x', keywords: [] } },
  };
  await w.record({ reading: { subject: 'fr' }, result: { tasks: [drawn] } });
  w.actor.actor = 'kid';
  w.actor.parentsOpen = true;
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId: 'job-1', approve: false });
  assert.equal((await w.library.read()).version({ id: 'rt-1', version: 1 })?.status, 'rejected');
});

test('a template proposed only for a task the reading refused does not wait for approval', async () => {
  const w = running();
  w.subjects.subjects = [...w.subjects.subjects, { ...w.subjects.subjects[0], id: 'ma', name: 'Mathe' }];
  const drawn = (task: Record<string, unknown>, name: string) => ({
    ...task,
    representation: {
      template: { ...NUMBER_LINE, name },
      values: { to: 40 },
      new: { description: name, keywords: [] },
    },
  });
  await w.record({ reading: { subject: 'ma' }, result: { tasks: [drawn(checked, 'Kept'), drawn(sum, 'Refused')] } });
  assert.equal(w.job().result?.refused, 1);
  assert.deepEqual(
    w.job().result?.templates?.map((t) => t.name),
    ['Kept'],
  );
  const statuses = (await w.library.read()).entries.map((e) => [e.name, e.versions[0].status]);
  assert.deepEqual(statuses, [
    ['Kept', 'pending'],
    ['Refused', 'rejected'],
  ]);
});

const homeworkSum = (question: string, solution: string) => ({
  topic: 'Rechnen',
  level: 1,
  kind: 'number',
  question: [question],
  solutions: [solution],
  check: { way: 'reverse', result: solution },
});

test('exercises that repeat the open homework are dropped and counted; other material keeps them', async () => {
  const tasks = [homeworkSum('2.75 + 3.4 = ?', '6.15'), homeworkSum('2.5 + 3.1 = ?', '5.6')];
  const answer = { ...RESULT, words: [], tasks };
  const w = running({ kind: 'exercises', subjectId: 'ma', subject: 'Mathe' });
  w.jobs.files.set('job-hw', homeworkJob(['3.4 + 2.75 =']));
  await w.record({ result: answer });
  assert.deepEqual([w.job().result?.tasks.length, w.job().result?.repeated], [1, 1]);

  const only = running({ kind: 'exercises', subjectId: 'ma', subject: 'Mathe' });
  only.jobs.files.set('job-hw', homeworkJob(['3.4 + 2.75 =']));
  await assert.rejects(only.record({ result: { ...answer, tasks: [tasks[0]] } }), { message: ONLY_HOMEWORK });

  const book = running();
  book.jobs.files.set('job-hw', homeworkJob(['3.4 + 2.75 =']));
  await book.record({ reading: { subject: 'ma' }, result: answer });
  assert.deepEqual([book.job().result?.tasks.length, book.job().result?.repeated], [2, undefined]);
});

test('exercises made from an old homework never repeat it either', async () => {
  const old = homeworkJob(['3.4 + 2.75 ='], { created: '2026-10-01T08:00:00.000Z' });
  const w = running({ kind: 'exercises', subjectId: 'ma', subject: 'Mathe', homeworkJobId: old.id });
  w.jobs.files.set(old.id, old);
  const tasks = [homeworkSum('2.75 + 3.4 = ?', '6.15'), homeworkSum('2.5 + 3.1 = ?', '5.6')];
  await w.record({ result: { ...RESULT, words: [], tasks } });
  assert.equal(w.job().result?.repeated, 1);
});
