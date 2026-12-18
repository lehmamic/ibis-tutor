import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { materialWorld } from '../../../../../test/fakes/materials.ts';
import { practiceWorld, waitingJob } from '../../../../../test/fakes/practice.ts';
import { find, sourceJob } from '../../../../../test/fakes/sources.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { ListInboxQuery, ListInboxQueryHandler } from './ListInbox.ts';

const KID = 'kim';

function setup() {
  const w = practiceWorld();
  const mw = materialWorld(w);
  const mediator = createMediator(
    [register(ListInboxQuery, new ListInboxQueryHandler(mw.materialDeps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
      eventHandlers: [],
    }),
  );
  return { w, mediator };
}

test('the inbox lists the jobs of the runner', async () => {
  const { w, mediator } = setup();
  assert.deepEqual(await mediator.send(ListInboxQuery, { kidId: KID }), []);
  w.jobs.files.set('job-1', waitingJob('job-1'));
  assert.deepEqual(
    (await mediator.send(ListInboxQuery, { kidId: KID })).map((j) => j.id),
    ['job-1'],
  );
});

test('the inbox shows a homework transcription only while it can be used, never an old one', async () => {
  for (const status of ['waiting', 'approved', 'running', 'failed', 'rejected'] as const) {
    const { w, mediator } = setup();
    const job = homeworkJob(['3 + 4 ='], { status });
    w.jobs.files.set(job.id, { ...job, homework: { ...job.homework, ask: 'Nummer 1' } });
    const [shown] = await mediator.send(ListInboxQuery, { kidId: KID });
    assert.equal(shown.homework?.ask, 'Nummer 1');
    assert.equal(!!shown.homework?.reading, status === 'waiting' || status === 'approved', status);
  }
});

test('each job in the inbox carries the name a new subject for it would get', async () => {
  const { w, mediator } = setup();
  w.jobs.files.set('job-1', waitingJob('job-1', { subjectId: '', suggestedSubject: 'Mathe' }));
  w.jobs.files.set('job-2', waitingJob('job-2', { subjectId: '', topics: ['Brüche'] }));
  assert.deepEqual((await mediator.send(ListInboxQuery, { kidId: KID })).map((j) => j.newSubject).sort(), [
    'Brüche',
    'Mathe',
  ]);
});

test('a bad kid id is rejected', async () => {
  const { mediator } = setup();
  await assert.rejects(mediator.send(ListInboxQuery, { kidId: '../x' }));
});

test('each listed job says what the window may do with it', async () => {
  const { w, mediator } = setup();
  w.jobs.files.set('job-1', waitingJob('job-1'));
  const [job] = await mediator.send(ListInboxQuery, { kidId: KID });
  assert.deepEqual([job.actions.decide, job.actions.waitsForParents], ['approve', true]);
});

test('a running job shows its step, the time it started and what to expect; each file of a batch its own state', async () => {
  const { w, mediator } = setup();
  const run = {
    startedAt: '2026-12-11T10:00:00.000Z',
    step: 'reading' as const,
    stepStartedAt: '2026-12-11T10:00:05.000Z',
    pages: 2,
    files: [
      { file: '1-1~a.jpg', state: 'read' as const },
      { file: '1-2~b.jpg', state: 'reading' as const },
    ],
    steps: [{ step: 'starting' as const, ms: 5000 }],
  };
  w.jobs.files.set('job-1', waitingJob('job-1', { status: 'running', result: undefined, materialId: 'm-1', run }));
  w.content.materials.files.push({
    id: 'm-1',
    source: 'file',
    files: ['1-1~a.jpg', '1-2~b.jpg'],
    jobId: 'job-1',
    created: '2026-12-11',
  });
  const [job] = await mediator.send(ListInboxQuery, { kidId: KID });
  assert.equal(job.progress?.file, 2);
  assert.deepEqual(
    job.progress?.steps.map((s) => [s.step, s.state]),
    [
      ['starting', 'done'],
      ['reading', 'running'],
      ['writing', 'next'],
    ],
  );
  assert.ok(job.progress!.expected.lowMs > 0 && job.progress!.slowAfterMs > job.progress!.expected.highMs);
  assert.deepEqual(
    job.files?.map((f) => [f.file, f.state]),
    [
      ['1-1~a.jpg', 'read'],
      ['1-2~b.jpg', 'reading'],
    ],
  );
});

test('after reading each file shows what came from it and its problem', async () => {
  const { w, mediator } = setup();
  const result = waitingJob('job-1').result!;
  w.jobs.files.set(
    'job-1',
    waitingJob('job-1', {
      materialId: 'm-1',
      result: {
        ...result,
        words: result.words.map((word) => ({ ...word, file: 'a.jpg' })),
        files: [{ file: 'b.jpg', problem: 'unscharf' }],
      },
    }),
  );
  w.content.materials.files.push({ id: 'm-1', source: 'file', files: ['a.jpg', 'b.jpg'], jobId: 'job-1', created: '' });
  const [job] = await mediator.send(ListInboxQuery, { kidId: KID });
  assert.equal(job.progress, undefined);
  assert.deepEqual(job.files, [
    { file: 'a.jpg', state: 'read', words: result.words.length, tasks: 0 },
    { file: 'b.jpg', state: 'problem', reason: 'unscharf', words: 0, tasks: 0 },
  ]);
});

test('a maths job from before the check lists its tasks without one; other subjects list none', async () => {
  const { w, mediator } = setup();
  const result = waitingJob('x').result!;
  const [task] = result.tasks;
  const tasks = [task, { ...task, check: { way: 'reverse' as const, result: 'la mère' } }, task];
  w.jobs.files.set('job-1', waitingJob('job-1', { subjectId: 'ma', subject: 'Mathe', result: { ...result, tasks } }));
  w.jobs.files.set('job-2', waitingJob('job-2', { result: { ...result, tasks } }));
  const jobs = await mediator.send(ListInboxQuery, { kidId: KID });
  assert.deepEqual(jobs.find((j) => j.id === 'job-1')?.unchecked, [0, 2]);
  assert.equal(jobs.find((j) => j.id === 'job-2')?.unchecked, undefined);
});

test('the inbox shows the labels of the mistakes among the stumbling blocks', async () => {
  const { w, mediator } = setup();
  const mistakes = [{ question: '52 − 17', given: '45', label: 'regrouping' as const, step: '2 − 7 umgedreht' }];
  const result = { ...waitingJob('x').result!, mistakes, stumblingBlocks: ['Minus'] };
  w.jobs.files.set('job-1', waitingJob('job-1', { result }));
  const [job] = await mediator.send(ListInboxQuery, { kidId: KID });
  assert.deepEqual(job.result?.stumblingBlocks, ['Übertrag', 'Minus']);
  assert.deepEqual(w.jobs.files.get('job-1')?.result?.stumblingBlocks, ['Minus']);
});

test('the kid sees a waiting find without address or content; the parents see all of it', async () => {
  const { w, mediator } = setup();
  w.jobs.files.set('job-1', sourceJob('job-1'));
  const forKid = await mediator.send(ListInboxQuery, { kidId: KID });
  assert.equal(forKid[0].find, undefined);
  assert.ok(!JSON.stringify(forKid).includes('example.ch'));
  w.actor.parentsOpen = true;
  const forParents = await mediator.send(ListInboxQuery, { kidId: KID });
  assert.equal(forParents[0].find?.url, 'https://example.ch/job-1');
  assert.equal(forParents[0].actions.decide, 'approve');
});

test('before approval the kid sees no text of the page, not even its title', async () => {
  const { w, mediator } = setup();
  w.jobs.files.set('job-1', sourceJob('job-1', { find: find('https://example.ch/x', { title: 'Seitentitel' }) }));
  const forKid = await mediator.send(ListInboxQuery, { kidId: KID });
  assert.equal(forKid[0].title, 'Quelle zu Brüche');
  assert.ok(!JSON.stringify(forKid).includes('Seitentitel'));
});

test('the card shows the parents only a language the subject does not know yet', async () => {
  const { w, mediator } = setup();
  const greek = { tag: 'el-GR', name: 'Griechisch', letters: ['ά'] };
  const job = waitingJob('job-1');
  w.jobs.files.set('job-1', { ...job, result: { ...job.result!, languages: [greek] } });
  const shown = async () => (await mediator.send(ListInboxQuery, { kidId: KID }))[0].newLanguages;
  assert.deepEqual(await shown(), [greek]);
  w.subjects.subjects[0].languages = [greek];
  assert.equal(await shown(), undefined);
});
