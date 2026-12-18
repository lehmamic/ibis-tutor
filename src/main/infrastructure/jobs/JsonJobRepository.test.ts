import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';
import type { Job } from '../../../shared/views/material.ts';

await useTempIbisHome('ibis-job-repository-');
const storage = await import('../persistence/storage.ts');
const { JsonJobRepository, saveJob } = await import('./JsonJobRepository.ts');
const { PROFILE_GONE } = await import('../../domain/kids/messages.ts');
const { JsonSubjectRepository } = await import('../persistence/JsonSubjectRepository.ts');

const job = (id: string, over: Partial<Job>): Job => ({
  id,
  file: '',
  subjectId: 'ma',
  subject: 'Mathe',
  title: id,
  status: 'running',
  created: new Date().toISOString(),
  ...over,
});

test('a job saved after its profile was deleted fails and does not bring the folder back', async () => {
  const kid = 'kim-gone';
  await storage.writeKidFile(kid, 'subjects.json', []);
  await saveJob(kid, job('job-1', {}));
  await storage.deleteKid(kid);
  await assert.rejects(saveJob(kid, job('job-1', { status: 'failed' })), new RegExp(PROFILE_GONE));
  assert.ok(!(await storage.listKids()).some((k) => k.id === kid));
  await assert.rejects(import('node:fs/promises').then((fs) => fs.access(storage.kidFolder(kid))));
});

test('a read gives the saved job, not the changed one of an open command, and touches no entity', async () => {
  const kid = 'kim-read';
  await storage.writeKidFile(kid, 'subjects.json', []);
  await saveJob(kid, job('job-7', {}));
  const jobs = new JsonJobRepository(new JsonSubjectRepository());
  jobs.begin(kid);
  const open = await jobs.load(kid, 'job-7');
  open!.fail('broken', '2026-12-11T10:00:00.000Z');
  assert.equal((await jobs.read(kid, 'job-7'))?.status, 'running');
  assert.deepEqual(
    (await jobs.readAll(kid)).map((j) => j.status),
    ['running'],
  );
  await jobs.readAll(kid);
  assert.deepEqual(jobs.pendingEvents(kid), []);
  assert.equal(await jobs.load(kid, 'job-7'), open);
  jobs.end(kid);
});

test('loadAll gives the jobs added in the open command, newest first, once each', async () => {
  const kid = 'kim-added';
  await storage.writeKidFile(kid, 'subjects.json', []);
  await saveJob(kid, job('job-1', { created: '2026-12-01T08:00:00.000Z' }));
  const jobs = new JsonJobRepository(new JsonSubjectRepository());
  jobs.begin(kid);
  const { MaterialJob } = await import('../../domain/material/MaterialJob.ts');
  const added = MaterialJob.restore(kid, job('job-2', { created: '2026-12-02T08:00:00.000Z' }));
  jobs.add(added);
  const all = await jobs.loadAll(kid);
  assert.deepEqual(
    all.map((j) => j.state.id),
    ['job-2', 'job-1'],
  );
  assert.equal(all[0], added);
  assert.equal((await jobs.loadAll(kid))[1], all[1]);
  jobs.end(kid);
});

test('an open job forgets a subject removed in the same command, while queries keep the saved subjects', async () => {
  const kid = 'kim-subject-gone';
  const fr = { id: 'fr', name: 'Französisch', color: '', book: '', level: 1, material: 0 };
  await storage.writeKidFile(kid, 'subjects.json', [fr]);
  await saveJob(kid, job('job-3', { subjectId: 'fr', subject: 'Französisch', status: 'waiting' }));
  const subjects = new JsonSubjectRepository();
  const jobs = new JsonJobRepository(subjects);
  assert.equal((await jobs.read(kid, 'job-3'))?.subjectId, 'fr');
  subjects.begin(kid);
  jobs.begin(kid);
  (await subjects.load(kid)).remove('fr');
  const open = await jobs.load(kid, 'job-3');
  assert.equal(open?.state.subjectId, '');
  assert.equal(open?.state.suggestedSubject, 'Französisch');
  assert.equal((await jobs.loadAll(kid))[0].state.subjectId, '');
  assert.equal((await jobs.readAll(kid))[0].subjectId, 'fr');
  assert.equal((await jobs.read(kid, 'job-3'))?.subjectId, 'fr');
  jobs.end(kid);
  subjects.end(kid);
});

test('a broken run or timing in a job file reads as missing, the job itself stays', async () => {
  const kid = 'kim-broken-run';
  await storage.writeKidFile(kid, 'subjects.json', []);
  const broken = { ...job('job-7', {}), run: {}, timing: { kind: 'material', totalMs: 1 } } as unknown as Job;
  await saveJob(kid, broken);
  const jobs = new JsonJobRepository(new JsonSubjectRepository());
  jobs.begin(kid);
  const loaded = await jobs.loadAll(kid);
  jobs.end(kid);
  assert.deepEqual(
    loaded.map((j) => [j.state.id, j.state.run, j.state.timing]),
    [['job-7', undefined, undefined]],
  );
});

test('a broken find or search in a job file reads as missing, the job itself stays', async () => {
  const kid = 'kim-broken-find';
  await storage.writeKidFile(kid, 'subjects.json', []);
  const broken = {
    ...job('job-8', {}),
    find: { url: 'https://page.example.ch/', title: 'Seite', quotes: 'x', kidMayOpen: 'yes' },
    search: { gap: 3 },
  } as unknown as Job;
  await saveJob(kid, broken);
  const jobs = new JsonJobRepository(new JsonSubjectRepository());
  jobs.begin(kid);
  const loaded = await jobs.loadAll(kid);
  jobs.end(kid);
  assert.deepEqual(
    loaded.map((j) => [j.state.id, j.state.find, j.state.search]),
    [['job-8', undefined, undefined]],
  );
});

test('a broken lesson request drops the lesson, a broken draft only the draft', async () => {
  const kid = 'kim-broken-lesson';
  await storage.writeKidFile(kid, 'subjects.json', []);
  const request = { objective: 'Ziel', reason: 'neu' };
  await saveJob(kid, { ...job('job-9', {}), lesson: { request: { objective: 3 } } } as unknown as Job);
  const source = { materialId: 'm-1' };
  const draft = {
    title: 'T',
    objective: 'Ziel',
    missing: [],
    mainSource: { materialId: 'm-1', label: 'Buch' },
    blocks: [{ type: 'text', text: 'gut', source }],
  };
  const { missing: _missing, ...withoutMissing } = draft;
  const drafts = {
    'job-10': { title: 'T', blocks: 'x' },
    'job-11': withoutMissing,
    'job-12': { ...draft, blocks: [...draft.blocks, { type: 'text', text: 'ohne Quelle' }] },
    'job-13': { ...draft, mainSource: { label: 'Buch' } },
    'job-14': draft,
  };
  for (const [id, d] of Object.entries(drafts))
    await saveJob(kid, { ...job(id, {}), lesson: { request, draft: d } } as unknown as Job);
  const jobs = new JsonJobRepository(new JsonSubjectRepository());
  const loaded = await jobs.readAll(kid);
  assert.deepEqual(loaded.map((j) => [j.id, j.lesson]).sort(), [
    ['job-10', { request }],
    ['job-11', { request }],
    ['job-12', { request }],
    ['job-13', { request }],
    ['job-14', { request, draft }],
    ['job-9', undefined],
  ]);
});

test('a broken sheet request drops the sheet part, a broken draft only the draft', async () => {
  const kid = 'kim-broken-reference';
  await storage.writeKidFile(kid, 'subjects.json', []);
  const draft = {
    title: 'T',
    missing: [],
    mainSource: { materialId: 'm-1', label: 'Buch' },
    blocks: [{ type: 'rule', text: 'gut', source: { materialId: 'm-1' } }],
  };
  const parts = {
    'job-20': { request: { reason: 3 } },
    'job-21': { request: { reason: 'neu' }, lessonIds: 'x', draft: { title: 'T', blocks: 'x' } },
    'job-22': { request: { reason: 'neu' }, lessonIds: ['l-1', 4], draft },
  };
  for (const [id, reference] of Object.entries(parts))
    await saveJob(kid, { ...job(id, {}), kind: 'reference', reference } as unknown as Job);
  const loaded = await new JsonJobRepository(new JsonSubjectRepository()).readAll(kid);
  assert.deepEqual(loaded.map((j) => [j.id, j.reference]).sort(), [
    ['job-20', undefined],
    ['job-21', { request: { reason: 'neu' }, lessonIds: [] }],
    ['job-22', { request: { reason: 'neu' }, lessonIds: ['l-1'], draft }],
  ]);
});

test('a job keeps its agent; a name this version does not know is dropped, the timing stays', async () => {
  const kid = 'kim-agent';
  await storage.writeKidFile(kid, 'subjects.json', []);
  const timing = {
    kind: 'exercises' as const,
    pages: 0,
    files: 0,
    totalMs: 5,
    steps: [],
    outcome: 'read' as const,
    attempts: 1,
    finishedAt: '2026-12-18T10:00:00.000Z',
  };
  const switched = { ...timing, agent: 'antigravity' as const, insteadOf: 'claude' as const };
  await saveJob(kid, job('job-1', { status: 'failed', timing: switched }));
  await saveJob(kid, job('job-2', { status: 'failed', timing: { ...timing, agent: 'codex' as never } }));
  const jobs = new JsonJobRepository(new JsonSubjectRepository());
  assert.deepEqual((await jobs.read(kid, 'job-1'))?.timing, switched);
  assert.deepEqual((await jobs.read(kid, 'job-2'))?.timing, timing);
});
