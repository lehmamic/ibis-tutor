import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeworkJob } from '../../../../test/fakes/homework.ts';
import { waitingJob } from '../../../../test/fakes/practice.ts';
import { openHomework } from './homework.ts';
import { CANCELLED, MaterialJob, MAX_JOB_ATTEMPTS, TOO_MANY_ATTEMPTS } from './MaterialJob.ts';
import { resultBlocks } from './resultBlocks.ts';
import type { Job, SheetMistake } from './types.ts';

const KID = 'kim';

const running = (over: Partial<Job> = {}) =>
  MaterialJob.restore(KID, waitingJob('job-1', { status: 'running', result: undefined, ...over }));

const RESULT = waitingJob('job-1').result!;
const NOW = '2026-12-11T10:00:00.000Z';

test('a run counts its attempt and clears the last error, up to the limit', () => {
  const job = running({ attempts: 1, error: 'alt' });
  assert.equal(job.startRun(NOW), true);
  assert.deepEqual([job.state.attempts, job.state.error, job.state.status], [2, undefined, 'running']);

  const tired = running({ attempts: MAX_JOB_ATTEMPTS });
  assert.equal(tired.startRun(NOW), false);
  assert.deepEqual([tired.state.status, tired.state.error], ['failed', TOO_MANY_ATTEMPTS]);

  assert.equal(MaterialJob.restore(KID, waitingJob('job-1')).startRun(NOW), false);
});

test('read material waits for the parents and tells Ibis, unless nobody needs to hear it', () => {
  const job = running();
  const place = { subjectId: 'fr', subject: 'Französisch', topics: ['Familie'], topicId: 'tp-a', suggestedTopic: 'X' };
  assert.equal(job.read({ title: 'Unité 3', result: RESULT, place }, { adults: false }, NOW), true);
  assert.deepEqual(
    [job.state.status, job.state.title, job.state.topicId, job.state.suggestedTopic],
    ['waiting', 'Unité 3', 'tp-a', 'X'],
  );
  assert.deepEqual(job.takeEvents(), [
    { type: 'MaterialRead', title: 'Unité 3', subject: 'Französisch', topics: ['Familie'], tasks: 1, adults: false },
  ]);
  assert.equal(job.read({ result: RESULT }, { adults: false }, NOW), false);

  const quiet = running();
  quiet.read({ result: RESULT }, null, NOW);
  assert.deepEqual(quiet.takeEvents(), []);

  const exercises = running({ kind: 'exercises' });
  exercises.read({ result: RESULT }, { adults: false }, NOW);
  assert.deepEqual([exercises.state.status, exercises.state.title], ['waiting', 'Unité 2']);
  assert.deepEqual(exercises.takeEvents(), []);
});

test('a new place drops what Claude no longer found', () => {
  const job = running({ goalId: 'g-1', suggestedSubject: 'Musik', topicId: 'tp-a' });
  job.read({ result: RESULT, place: { subjectId: 'fr', subject: 'Französisch', topics: [] } }, null, NOW);
  assert.deepEqual(
    [job.state.goalId, job.state.suggestedSubject, job.state.topicId, job.state.suggestedTopic],
    [undefined, undefined, undefined, undefined],
  );
});

test('fail and checked change only a running job', () => {
  const job = running();
  assert.equal(job.fail('kaputt', NOW), true);
  assert.deepEqual([job.state.status, job.state.error], ['failed', 'kaputt']);
  assert.equal(job.fail('nochmals', NOW), false);

  const check = running({ kind: 'worksheet-check' });
  assert.equal(check.checked(NOW, 'Blatt A2B: 3 von 4 richtig'), true);
  assert.deepEqual([check.state.status, check.state.title], ['approved', 'Blatt A2B: 3 von 4 richtig']);
  assert.equal(running().checked(NOW), true);
  assert.equal(MaterialJob.restore(KID, waitingJob('job-1')).checked(NOW), false);
});

test('the topic follows a merge and goes when it is gone, but exercises keep theirs', () => {
  const merged = running({ topicId: 'tp-old' });
  merged.followTopic({ id: 'tp-new', subject: 'fr' });
  assert.equal(merged.state.topicId, 'tp-new');

  const gone = running({ topicId: 'tp-a' });
  gone.followTopic(undefined);
  assert.equal(gone.state.topicId, undefined);

  const other = running({ topicId: 'tp-a' });
  other.followTopic({ id: 'tp-a', subject: 'ma' });
  assert.equal(other.state.topicId, undefined);

  const exercises = running({ kind: 'exercises', topicId: 'tp-a' });
  exercises.followTopic(undefined);
  assert.equal(exercises.state.topicId, 'tp-a');
});

test('a job from an older version without a kind is material when it has a file or a text', () => {
  assert.equal(running({ kind: undefined, file: 'a.jpg' }).kind, 'material');
  assert.equal(running({ kind: undefined, file: '', text: 'Familie' }).kind, 'material');
  assert.equal(running({ kind: undefined, file: '' }).kind, 'exercises');
});

test('a run is kept on the job, moves with what Claude does and becomes a timing when the job ends', () => {
  const job = running({ attempts: 0 });
  assert.equal(job.progress({ type: 'answer' }, NOW), false);
  job.startRun('2026-12-11T10:00:00.000Z');
  assert.equal(job.progress({ type: 'files', files: ['a.jpg'], pages: 1 }, '2026-12-11T10:00:01.000Z'), true);
  assert.equal(job.progress({ type: 'read', file: 'a.jpg' }, '2026-12-11T10:00:10.000Z'), true);
  assert.equal(job.progress({ type: 'skill', name: 'material' }, '2026-12-11T10:00:11.000Z'), false);
  assert.equal(job.state.run?.step, 'reading');
  job.read({ result: RESULT }, null, '2026-12-11T10:01:00.000Z');
  assert.equal(job.state.run, undefined);
  assert.deepEqual(job.state.timing, {
    kind: 'material',
    pages: 1,
    files: 1,
    totalMs: 60000,
    steps: [
      { step: 'starting', ms: 10000 },
      { step: 'reading', ms: 50000 },
    ],
    outcome: 'read',
    attempts: 1,
    finishedAt: '2026-12-11T10:01:00.000Z',
  });
  assert.equal(job.progress({ type: 'answer' }, NOW), false);
});

test('a run left from before a restart is marked as resumed', () => {
  const job = running({ attempts: 1 });
  job.startRun(NOW);
  job.progress({ type: 'files', files: ['a.jpg'], pages: 1 }, NOW);
  job.progress({ type: 'read', file: 'a.jpg' }, NOW);
  const after = MaterialJob.restore(KID, structuredClone(job.state));
  after.startRun('2026-12-11T10:05:00.000Z');
  assert.deepEqual(after.state.run?.resumed, { step: 'reading', file: 1 });
  assert.equal(after.state.run?.startedAt, '2026-12-11T10:05:00.000Z');
});

test('a cancelled job fails with a calm text and its timing says it was cancelled', () => {
  const job = running();
  job.startRun(NOW);
  assert.equal(job.cancel('2026-12-11T10:00:30.000Z'), true);
  assert.deepEqual([job.state.status, job.state.error, job.state.timing?.outcome], ['failed', CANCELLED, 'cancelled']);
  assert.equal(job.cancel(NOW), false);
  assert.equal(job.fail('später', NOW), false);
});

test('a running sheet check cannot be cancelled', () => {
  const job = running({ kind: 'worksheet-check', worksheetId: 'ws-1' });
  assert.equal(job.cancel(NOW), false);
  assert.equal(job.state.status, 'running');
});

test('a removed file takes its mistakes and their labels along, what another file or Claude also named stays', () => {
  const mistake = (label: SheetMistake['label'], file?: string): SheetMistake => ({
    label,
    step: 's',
    question: 'q',
    given: '1',
    ...(file ? { file } : {}),
  });
  const mistakes = [
    mistake('regrouping', 'a.jpg'),
    mistake('units', 'a.jpg'),
    mistake('counting', 'a.jpg'),
    mistake('units', 'b.jpg'),
    mistake('rounding'),
  ];
  const result = { ...RESULT, mistakes, stumblingBlocks: ['Zählfehler'] };
  const job = MaterialJob.restore(KID, waitingJob('job-1', { result }));
  job.dropFile('a.jpg');
  assert.deepEqual(resultBlocks(job.state.result), ['Einheiten', 'Runden', 'Zählfehler']);

  const only = MaterialJob.restore(KID, waitingJob('job-1', { result: { ...result, mistakes: mistakes.slice(0, 2) } }));
  only.dropFile('a.jpg');
  assert.equal('mistakes' in only.state.result!, false);
});

test('a search ends done with the number of finds and tells Ibis; only a running search does', () => {
  const search = running({ kind: 'source-search', subjectId: 'ma', topicId: 'tp-b', search: { gap: 'Brüche' } });
  assert.equal(search.found(2, false, NOW), true);
  assert.deepEqual([search.state.status, search.state.found], ['approved', 2]);
  assert.deepEqual(search.takeEvents(), [
    { type: 'SourcesFound', jobId: 'job-1', subject: 'ma', topicId: 'tp-b', count: 2, byParents: false },
  ]);
  assert.equal(search.found(1, false, NOW), false);
  assert.equal(running().found(1, false, NOW), false);
});

test('a decision on a find tells Ibis without the address; taking material back later says nothing', () => {
  const props = { kind: 'source' as const, status: 'waiting' as const, materialId: 'm-1', result: undefined };
  const yes = MaterialJob.restore(KID, waitingJob('job-1', props));
  yes.approve('parents');
  assert.deepEqual(yes.takeEvents(), [
    { type: 'SourceApproved', materialId: 'm-1', title: 'Unité 2', subject: 'fr', by: 'parents' },
  ]);
  yes.reject();
  assert.deepEqual(yes.takeEvents(), []);
  const no = MaterialJob.restore(KID, waitingJob('job-2', props));
  no.reject();
  assert.deepEqual(no.takeEvents(), [{ type: 'SourceRejected', subject: 'fr' }]);
});

test('a lesson job waits with its draft, then keeps its lesson and whether the parents saw it', () => {
  const draft = {
    title: 'Brüche',
    objective: 'Brüche addieren',
    purpose: 'Prüfung',
    afterwards: 'Brüche addieren',
    mainSource: { materialId: 'm1', label: 'Buch' },
    blocks: [],
    missing: [],
    dropped: 0,
  };
  const job = MaterialJob.queue<Job>(
    'k1',
    {
      id: 'j1',
      kind: 'lesson',
      file: '',
      subjectId: 'ma',
      subject: 'Mathe',
      topicId: 'tp-1',
      title: 'Lektion',
      status: 'running',
      created: '2026-12-16',
      lesson: { request: { objective: 'Brüche addieren', reason: 'neu' } },
    },
    'inbox',
  );
  job.startRun('2026-12-16T08:00:00Z');
  assert.ok(job.lessonDrafted(draft, '2026-12-16T08:05:00Z'));
  assert.equal(job.state.status, 'waiting');
  assert.equal(job.state.title, 'Brüche');
  assert.equal(job.state.timing?.kind, 'lesson');
  job.approve('parents');
  job.lessonApproved('l1', false);
  assert.ok(job.notice());
  assert.ok(!job.notice());
  assert.deepEqual(job.state.lesson?.lessonId, 'l1');
});

test('a reference job waits with its draft, then keeps its sheet and whether the parents saw it', () => {
  const draft = {
    title: 'Brüche',
    mainSource: { materialId: 'm1', label: 'Buch' },
    blocks: [],
    missing: [],
    dropped: 0,
  };
  const job = MaterialJob.queue<Job>(
    'k1',
    {
      id: 'j2',
      kind: 'reference',
      file: '',
      subjectId: 'ma',
      subject: 'Mathe',
      topicId: 'tp-1',
      title: 'Spickzettel',
      status: 'running',
      created: '2026-12-16',
      reference: { request: { reason: 'neu' }, lessonIds: ['l1'] },
    },
    'inbox',
  );
  job.startRun('2026-12-16T08:00:00Z');
  assert.ok(!job.lessonDrafted({ ...draft, objective: '', purpose: '', afterwards: '' }, '2026-12-16T08:01:00Z'));
  assert.ok(job.referenceDrafted(draft, '2026-12-16T08:05:00Z'));
  assert.equal(job.state.status, 'waiting');
  assert.equal(job.state.timing?.kind, 'reference');
  job.approve('parents');
  job.referenceApproved('rf-1', false);
  assert.ok(job.notice());
  assert.ok(!job.notice());
  assert.equal(job.state.reference?.referenceId, 'rf-1');
});

test('a homework photo is read without a result; reading it again keeps the old transcription as a guard', () => {
  const job = MaterialJob.restore(KID, homeworkJob([], { status: 'running', homework: { ask: 'Nummer 2' } }));
  const tasks = homeworkJob(['1 + 1 =', '2 + 2 =']).homework!.reading!.tasks;
  const reading = {
    tasks: [
      { ...tasks[0], file: 'a.jpg' },
      { ...tasks[1], file: 'b.jpg' },
    ],
    files: [{ file: 'a.jpg' }],
  };
  const place = { subjectId: 'ma', subject: 'Mathe', topics: [] };
  assert.equal(job.homeworkRead({ title: 'Blatt 3', reading, place }, NOW), true);
  assert.deepEqual([job.state.status, job.state.title, job.state.result], ['waiting', 'Blatt 3', undefined]);
  assert.equal(job.homeworkRead({ reading, place }, NOW), false);
  job.dropFile('a.jpg');
  assert.deepEqual([job.state.homework?.reading?.tasks.length, job.state.homework?.reading?.files], [1, []]);
  job.reread('inbox');
  assert.equal(job.state.status, 'running');
  assert.deepEqual(openHomework([job.state], '2026-01-01'), ['2 + 2 =']);
  job.fail('kaputt', NOW);
  assert.deepEqual(openHomework([job.state], '2026-01-01'), ['2 + 2 =']);
  job.reread('inbox');
  assert.equal(job.homeworkRead({ reading: { tasks: [tasks[0]] }, place }, NOW), true);
  assert.deepEqual(openHomework([job.state], '2026-01-01'), ['1 + 1 =']);
});
