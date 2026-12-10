import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';
import type { Job } from '../../../shared/views/material.ts';
import { AVATAR_TIME_LIMIT_SECONDS } from '../../../shared/views/setup.ts';
import type { IAppMode } from '../../application/abstractions/IAppMode.ts';
import type { ClaudeReply, ClaudeTask } from '../../application/abstractions/IClaudeRunner.ts';
import type { Mediator } from '../../application/abstractions/Mediator.ts';

await useTempIbisHome('ibis-job-runner-');
const storage = await import('../persistence/storage.ts');
const jobs = await import('../../../../test/fakes/jobs.ts');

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
    about: '',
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

const { JobRunner } = await import('./JobRunner.ts');
const { MemoryLogger } = await import('../../../../test/fakes/MemoryLogger.ts');

function avatarRunner(answer: (task: ClaudeTask) => Promise<ClaudeReply>) {
  const asked: ClaudeTask[] = [];
  const logger = new MemoryLogger();
  const runner = new JobRunner({
    claude: { ask: (task) => (asked.push(task), answer(task)) },
    mode: {} as IAppMode,
    mediator: {} as Mediator,
    logger,
  });
  return { runner, asked, logger };
}

test('an avatar is drawn as a short call without tools, with its own time limit', async () => {
  const { runner, asked } = avatarRunner(async () => ({ ok: true, text: '<svg viewBox="0 0 10 10"></svg>' }));
  const answer = await runner.drawAvatar('a fox', '/data');
  assert.equal(answer.ok, true);
  assert.equal(asked[0].kind, 'avatar');
  assert.deepEqual(asked[0].tools, []);
  assert.equal(asked[0].timeLimitMs, AVATAR_TIME_LIMIT_SECONDS * 1000);
});

test('a picture that is not a usable SVG gives badAnswer, and the log keeps no picture text', async () => {
  const { runner, logger } = avatarRunner(async () => ({ ok: true, text: 'Here is your fox!' }));
  assert.deepEqual(await runner.drawAvatar('a fox', '/data'), { ok: false, reason: 'badAnswer' });
  assert.ok(!JSON.stringify(logger.entries).includes('fox'));
});

test('a failed call passes its reason on', async () => {
  const { runner } = avatarRunner(async () => ({ ok: false, error: 'x', reason: 'notLoggedIn' }));
  assert.deepEqual(await runner.drawAvatar('a fox', '/data'), { ok: false, reason: 'notLoggedIn' });
});

test('cancelling aborts the running drawing', async () => {
  const { runner } = avatarRunner(
    (task) =>
      new Promise((resolve) =>
        task.signal!.addEventListener('abort', () => resolve({ ok: false, error: 'x', reason: 'cancelled' })),
      ),
  );
  const drawing = runner.drawAvatar('a fox', '/data');
  runner.cancelAvatar();
  assert.deepEqual(await drawing, { ok: false, reason: 'cancelled' });
});
