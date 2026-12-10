import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import type { Job } from '../src/shared/views/material.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-jobs-');
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const jobs = await import('./fakes/jobs.ts');

const KID = 'kim-jobs';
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
const save = (j: Job) => storage.writeJson(path.join(storage.kidFolder(KID), 'inbox', j.id + '.json'), j);
const load = async (id: string) => (await jobs.inbox(KID)).find((j) => j.id === id)!;

test('interrupted jobs are started again at the next start, and never hang', async () => {
  await storage.writeKidFile(KID, 'profile.json', {
    id: KID,
    nickname: 'Kim',
    avatar: '🦉',
    age: 11,
    grade: '',
    goal: '',
    maxMinutes: 20,
    freeDays: [],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-01-01',
  });
  await storage.writeKidFile(KID, 'subjects.json', []);
  await save(job('job-1', { kind: 'material', file: 'gone.jpg' }));
  await save(job('job-2', { kind: 'exercises' }));
  await save(job('job-3', { kind: 'material', file: 'x.jpg', attempts: 3 }));
  await save(job('job-4', { status: 'waiting' }));

  const news: string[] = [];
  const resumed = await jobs.resumeJobs((kid) => news.push(kid));
  assert.equal(resumed, 2);
  // Why: the resumed jobs run in the background, and a slow CI machine needs longer than 50 ms.
  for (let i = 0; i < 100 && (news.length < 3 || (await jobs.inbox(KID)).some((j) => j.status === 'running')); i++) {
    await new Promise((r) => setTimeout(r, 20));
  }

  const one = await load('job-1');
  assert.equal(one.status, 'failed');
  assert.match(one.error!, /nochmals hoch/);
  assert.equal(one.attempts, 1);
  assert.equal((await load('job-2')).status, 'failed');
  assert.equal((await load('job-3')).status, 'failed');
  assert.match((await load('job-3')).error!, /mehrmals/);
  assert.equal((await load('job-4')).status, 'waiting');
  assert.ok(news.length >= 3);

  assert.equal(await jobs.resumeJobs(() => {}), 0);
});

test('a job saved after its profile was deleted fails and does not bring the folder back', async () => {
  const { saveJob, PROFILE_GONE } = await import('../src/main/infrastructure/jobs/JsonJobRepository.ts');
  const kid = 'kim-gone';
  await storage.writeKidFile(kid, 'subjects.json', []);
  await saveJob(kid, job('job-1', {}));
  await storage.deleteKid(kid);
  await assert.rejects(saveJob(kid, job('job-1', { status: 'failed' })), new RegExp(PROFILE_GONE));
  assert.ok(!(await storage.listKids()).some((k) => k.id === kid));
  await assert.rejects(import('node:fs/promises').then((fs) => fs.access(storage.kidFolder(kid))));
});
