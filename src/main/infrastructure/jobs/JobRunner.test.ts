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

test('a check job for a sheet without a photo marks the sheet as failed', async () => {
  const { StartJobRunCommand } = await import('../../application/jobs/commands/StartJobRun.ts');
  const { FailWorksheetCheckCommand } = await import('../../application/worksheets/commands/FailWorksheetCheck.ts');
  const { GetWorksheetCheckPromptQuery, NO_SCAN } =
    await import('../../application/worksheets/queries/GetWorksheetCheckPrompt.ts');
  const { KidError } = await import('../../domain/KidError.ts');
  const kid = 'kim-no-scan';
  await storage.writeJson(path.join(storage.kidFolder(kid), 'profile.json'), { id: kid });
  const failed: unknown[] = [];
  let ended: () => void = () => {};
  const finished = new Promise<void>((resolve) => (ended = resolve));
  const mediator = {
    send: async (type: unknown, input: unknown) => {
      if (type === StartJobRunCommand) return job('job-9', { kind: 'worksheet-check', worksheetId: 'ws-9' });
      if (type === GetWorksheetCheckPromptQuery) throw new KidError(NO_SCAN);
      if (type === FailWorksheetCheckCommand) failed.push(input);
      return null;
    },
  } as unknown as Mediator;
  const runner = new JobRunner({
    claude: { ask: () => Promise.reject(new Error('no call expected')) },
    mode: {} as IAppMode,
    mediator,
    logger: new MemoryLogger(),
  });
  runner.start(kid, 'job-9', ended);
  await finished;
  assert.deepEqual(failed, [{ kidId: kid, sheetId: 'ws-9', error: NO_SCAN }]);
});

test('a cancelled sheet check keeps the scan: the sheet is not marked as failed', async () => {
  const { StartJobRunCommand } = await import('../../application/jobs/commands/StartJobRun.ts');
  const { FailWorksheetCheckCommand } = await import('../../application/worksheets/commands/FailWorksheetCheck.ts');
  const { GetWorksheetCheckPromptQuery } =
    await import('../../application/worksheets/queries/GetWorksheetCheckPrompt.ts');
  const kid = 'kim-cancel-check';
  await storage.writeJson(path.join(storage.kidFolder(kid), 'profile.json'), { id: kid });
  await storage.writeJson(path.join(storage.kidFolder(kid), 'worksheets', 'ws-8.jpg'), {});
  const sent: string[] = [];
  let ended: () => void = () => {};
  const finished = new Promise<void>((resolve) => (ended = resolve));
  const mediator = {
    send: async (type: { name: string }) => {
      sent.push(type.name);
      if (type === StartJobRunCommand) return job('job-8', { kind: 'worksheet-check', worksheetId: 'ws-8' });
      if (type === GetWorksheetCheckPromptQuery)
        return { checked: false, sheetId: 'ws-8', code: 'A7K', title: 'Blatt', scan: 'ws-8.jpg', tasks: [] };
      if (type === FailWorksheetCheckCommand) return true;
      return false;
    },
  } as unknown as Mediator;
  const logger = new MemoryLogger();
  const runner = new JobRunner({
    claude: {
      ask: (task) =>
        new Promise((resolve) =>
          task.signal!.addEventListener('abort', () =>
            resolve({ ok: false, error: 'Abgebrochen.', reason: 'cancelled' }),
          ),
        ),
    },
    mode: {} as IAppMode,
    mediator,
    logger,
  });
  runner.start(kid, 'job-8', ended);
  await new Promise((r) => setTimeout(r, 20));
  runner.cancel(kid, 'job-8');
  await finished;
  assert.ok(!sent.includes('FailWorksheetCheck'));
  assert.equal(logger.entries.find((e) => e.event === 'job.finished')!.fields!.outcome, 'cancelled');
});

async function runnerWith(over: { ask: (task: ClaudeTask) => Promise<ClaudeReply>; failed?: boolean }) {
  const { StartJobRunCommand } = await import('../../application/jobs/commands/StartJobRun.ts');
  const { RecordJobProgressCommand } = await import('../../application/jobs/commands/RecordJobProgress.ts');
  const { RecordJobResultCommand } = await import('../../application/jobs/commands/RecordJobResult.ts');
  const { FailJobCommand } = await import('../../application/jobs/commands/FailJob.ts');
  const { GetExercisesPromptQuery } = await import('../../application/jobs/queries/GetExercisesPrompt.ts');
  const { freshRun } = await import('../../domain/material/jobProgress.ts');
  const sent: string[] = [];
  const mediator = {
    send: async (type: { name: string }, input: { activity?: { type: string } }) => {
      sent.push(type.name + (input.activity ? ':' + input.activity.type : ''));
      if (type === StartJobRunCommand)
        return job('job-5', { kind: 'exercises', title: 'Brüche', run: freshRun(new Date().toISOString()) });
      if (type === GetExercisesPromptQuery) return { age: 11, topic: 'Brüche' };
      if (type === RecordJobProgressCommand) return true;
      if (type === RecordJobResultCommand) return true;
      if (type === FailJobCommand) return over.failed ?? true;
      return false;
    },
  } as unknown as Mediator;
  const logger = new MemoryLogger();
  const runner = new JobRunner({ claude: { ask: over.ask }, mode: {} as IAppMode, mediator, logger });
  const ends: unknown[] = [];
  let news = 0;
  const finished = new Promise<void>((resolve) =>
    runner.start('kim-run', 'job-5', (end) => {
      news++;
      if (end !== undefined || news > 1) ends.push(end);
      if (end || sent.includes('FailJob')) resolve();
    }),
  );
  return { runner, sent, logger, ends, finished };
}

test('a job reports its steps in order, ends with a note and logs the time of each step', async () => {
  const w = await runnerWith({
    ask: async (task) => {
      task.onActivity?.({ type: 'skill', name: 'ibis:material' });
      task.onActivity?.({ type: 'answer' });
      return { ok: true, text: '{"tasks":[]}' };
    },
  });
  await w.finished;
  assert.deepEqual(w.sent, [
    'StartJobRun',
    'GetExercisesPrompt',
    'RecordJobProgress:answer',
    'RecordJobResult',
    'ApproveJob',
  ]);
  assert.deepEqual(w.ends.at(-1), { kind: 'exercises', outcome: 'done' });
  const finished = w.logger.entries.find((e) => e.event === 'job.finished')!.fields!;
  assert.equal(finished.outcome, 'read');
  assert.equal(typeof finished.startingMs, 'number');
  assert.equal(typeof finished.writingMs, 'number');
});

test('a cancelled job stops Claude and ends without a note', async () => {
  const w = await runnerWith({
    failed: false,
    ask: (task) =>
      new Promise((resolve) =>
        task.signal!.addEventListener('abort', () =>
          resolve({ ok: false, error: 'Abgebrochen.', reason: 'cancelled' }),
        ),
      ),
  });
  await new Promise((r) => setTimeout(r, 20));
  w.runner.cancel('kim-run', 'job-5');
  await w.finished;
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(w.sent.includes('FailJob'));
  assert.ok(w.ends.every((end) => end === undefined));
  assert.equal(w.logger.entries.find((e) => e.event === 'job.finished')!.fields!.outcome, 'cancelled');
});

test('a failed job ends with a failure note', async () => {
  const w = await runnerWith({
    ask: async () => ({ ok: false, error: 'Claude hat zu lange gebraucht.', reason: 'timeout' }),
  });
  await w.finished;
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(w.ends.at(-1), { kind: 'exercises', outcome: 'failed' });
});
