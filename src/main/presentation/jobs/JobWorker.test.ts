import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';
import type { Job } from '../../../shared/views/material.ts';
import type { IAgentWork, JobListener } from '../../application/abstractions/IAgentWork.ts';
import type { Mediator } from '../../application/abstractions/Mediator.ts';

await useTempIbisHome('ibis-job-worker-');
const storage = await import('../../infrastructure/persistence/storage.ts');
const jobs = await import('../../../../test/fakes/jobs.ts');
const { JobWorker } = await import('./JobWorker.ts');
const { MemoryLogger } = await import('../../../../test/fakes/MemoryLogger.ts');
const { KidError } = await import('../../domain/KidError.ts');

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

type Work = Pick<
  IAgentWork,
  | 'readMaterial'
  | 'makeExercises'
  | 'readWorksheet'
  | 'diagnoseSheet'
  | 'reviseRepresentation'
  | 'searchSources'
  | 'writeLesson'
  | 'writeReference'
>;
const noWork: Work = {
  readMaterial: () => Promise.reject(new Error('no call expected')),
  makeExercises: () => Promise.reject(new Error('no call expected')),
  readWorksheet: () => Promise.reject(new Error('no call expected')),
  diagnoseSheet: () => Promise.reject(new Error('no call expected')),
  reviseRepresentation: () => Promise.reject(new Error('no call expected')),
  searchSources: () => Promise.reject(new Error('no call expected')),
  writeLesson: () => Promise.reject(new Error('no call expected')),
  writeReference: () => Promise.reject(new Error('no call expected')),
};
const kidsThere = { exists: async () => true };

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
  const ends = new Map<string, unknown>();
  const resumed = await jobs.resumeJobs((kid, jobId, end) => {
    news.push(kid);
    if (end) ends.set(jobId, end);
  });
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
  assert.deepEqual(ends.get('job-3'), { kind: 'material', outcome: 'failed' });
  assert.equal((await load('job-4')).status, 'waiting');
  assert.ok(news.length >= 3);

  assert.equal(await jobs.resumeJobs(() => {}), 0);
});

test('a check job for a sheet without a photo marks the sheet as failed', async () => {
  const { StartJobRunCommand } = await import('../../application/jobs/commands/StartJobRun.ts');
  const { FailWorksheetCheckCommand } = await import('../../application/worksheets/commands/FailWorksheetCheck.ts');
  const { GetWorksheetCheckPromptQuery, NO_SCAN } =
    await import('../../application/worksheets/queries/GetWorksheetCheckPrompt.ts');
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
  const worker = new JobWorker({ mediator, work: noWork, kids: kidsThere, logger: new MemoryLogger() });
  worker.start('kim-no-scan', 'job-9', ended);
  await finished;
  assert.deepEqual(failed, [{ kidId: 'kim-no-scan', sheetId: 'ws-9', error: NO_SCAN }]);
});

async function workerWith(over: {
  makeExercises: (listener: JobListener) => Promise<Record<string, unknown>>;
  failed?: boolean;
  refuse?: string;
}) {
  const { StartJobRunCommand } = await import('../../application/jobs/commands/StartJobRun.ts');
  const { RecordJobProgressCommand } = await import('../../application/jobs/commands/RecordJobProgress.ts');
  const { RecordJobResultCommand } = await import('../../application/jobs/commands/RecordJobResult.ts');
  const { FailJobCommand } = await import('../../application/jobs/commands/FailJob.ts');
  const { GetExercisesPromptQuery } = await import('../../application/jobs/queries/GetExercisesPrompt.ts');
  const { freshRun } = await import('../../domain/material/jobProgress.ts');
  const sent: string[] = [];
  const errors: string[] = [];
  const mediator = {
    send: async (type: { name: string }, input: { activity?: { type: string }; error?: string }) => {
      sent.push(type.name + (input.activity ? ':' + input.activity.type : ''));
      if (type === StartJobRunCommand)
        return job('job-5', { kind: 'exercises', title: 'Brüche', run: freshRun(new Date().toISOString()) });
      if (type === GetExercisesPromptQuery) return { age: 11, topic: 'Brüche' };
      if (type === RecordJobProgressCommand) return true;
      if (type === RecordJobResultCommand) {
        if (over.refuse) throw new KidError(over.refuse);
        return true;
      }
      if (type === FailJobCommand) {
        errors.push(input.error!);
        return over.failed ?? true;
      }
      return false;
    },
  } as unknown as Mediator;
  const logger = new MemoryLogger();
  const work: Work = { ...noWork, makeExercises: (_kidId, _prompt, listener) => over.makeExercises(listener) };
  const worker = new JobWorker({ mediator, work, kids: kidsThere, logger });
  const ends: unknown[] = [];
  let news = 0;
  const finished = new Promise<void>((resolve) =>
    worker.start('kim-run', 'job-5', (end) => {
      news++;
      if (end !== undefined || news > 1) ends.push(end);
      if (end || sent.includes('FailJob')) resolve();
    }),
  );
  return { worker, sent, errors, logger, ends, finished };
}

test('a job reports its steps in order, ends with a note and logs the time of each step', async () => {
  const w = await workerWith({
    makeExercises: async (listener) => {
      assert.equal(listener.jobId, 'job-5');
      void listener.record({ type: 'skill', name: 'material' });
      void listener.record({ type: 'answer' });
      return { tasks: [] };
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

test('a cancelled job stops the work and ends without a note', async () => {
  const w = await workerWith({
    failed: false,
    makeExercises: (listener) =>
      new Promise((_resolve, reject) =>
        listener.signal.addEventListener('abort', () => reject(new KidError('Abgebrochen.'))),
      ),
  });
  await new Promise((r) => setTimeout(r, 20));
  w.worker.cancel('kim-run', 'job-5');
  await w.finished;
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(w.sent.includes('FailJob'));
  assert.ok(w.ends.every((end) => end === undefined));
  assert.equal(w.logger.entries.find((e) => e.event === 'job.finished')!.fields!.outcome, 'cancelled');
});

test('a failed job ends with a failure note that carries the text of the work', async () => {
  const w = await workerWith({
    makeExercises: () => Promise.reject(new KidError('Claude hat zu lange gebraucht.')),
  });
  await w.finished;
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(w.ends.at(-1), { kind: 'exercises', outcome: 'failed' });
  assert.deepEqual(w.errors, ['Claude hat zu lange gebraucht.']);
  assert.ok(!w.logger.entries.some((e) => e.event === 'job.failed'));
});

test('a result the app refuses fails the job with its text, so it can be tried again', async () => {
  const refuse = 'Claude hat die Mathe-Aufgaben nicht geprüft. Versuch es nochmals.';
  const w = await workerWith({ refuse, makeExercises: async () => ({ tasks: [] }) });
  await w.finished;
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(w.errors, [refuse]);
  assert.deepEqual(w.ends.at(-1), { kind: 'exercises', outcome: 'failed' });
});

test('an unexpected error fails the job with a general text and goes to the log', async () => {
  const w = await workerWith({ makeExercises: () => Promise.reject(new Error('disk full')) });
  await w.finished;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(w.errors.length, 1);
  assert.notEqual(w.errors[0], 'disk full');
  assert.ok(w.logger.entries.some((e) => e.event === 'job.failed'));
});

test('waiting jobs are approved and the inbox is told once', async () => {
  const { ApproveJobCommand } = await import('../../application/jobs/commands/ApproveJob.ts');
  const { ListOpenJobsQuery } = await import('../../application/jobs/queries/ListOpenJobs.ts');
  const approved: unknown[] = [];
  const mediator = {
    send: async (type: unknown, input: unknown) => {
      if (type === ListOpenJobsQuery)
        return [
          { kidId: 'a', resume: [], approve: ['job-1', 'job-2'] },
          { kidId: 'b', resume: [], approve: ['job-3'] },
        ];
      if (type === ApproveJobCommand) return approved.push(input) !== 2;
      return null;
    },
  } as unknown as Mediator;
  const worker = new JobWorker({ mediator, work: noWork, kids: kidsThere, logger: new MemoryLogger() });
  let told = 0;
  assert.equal(await worker.approveWaiting(() => told++), 2);
  assert.equal(approved.length, 3);
  assert.equal(told, 1);
});

type CheckRun = { alreadyChecked?: boolean; nothingToDiagnose?: boolean; diagnose: Work['diagnoseSheet'] };

async function checkWith(over: CheckRun) {
  const { StartJobRunCommand } = await import('../../application/jobs/commands/StartJobRun.ts');
  const { GetWorksheetCheckPromptQuery } =
    await import('../../application/worksheets/queries/GetWorksheetCheckPrompt.ts');
  const { GetSheetDiagnosisPromptQuery } =
    await import('../../application/worksheets/queries/GetSheetDiagnosisPrompt.ts');
  const { RecordWorksheetCheckCommand } = await import('../../application/worksheets/commands/RecordWorksheetCheck.ts');
  const { FinishCheckJobCommand } = await import('../../application/jobs/commands/FinishCheckJob.ts');
  const sent: string[] = [];
  const titles: (string | undefined)[] = [];
  const mediator = {
    send: async (type: { name: string }, input: { title?: string }) => {
      sent.push(type.name);
      if (type === StartJobRunCommand) return job('job-8', { kind: 'worksheet-check', worksheetId: 'ws-m' });
      if (type === GetWorksheetCheckPromptQuery)
        return over.alreadyChecked ? { checked: true } : { checked: false, sheetId: 'ws-m', code: 'M2B' };
      if (type === RecordWorksheetCheckCommand)
        return { right: 1, total: 4, unsure: [], title: 'Blatt M2B: 1 von 4 richtig' };
      if (type === GetSheetDiagnosisPromptQuery)
        return over.nothingToDiagnose ? null : { sheetId: 'ws-m', tasks: [{ n: 1 }] };
      if (type === FinishCheckJobCommand) return !!titles.push(input.title);
      return null;
    },
  } as unknown as Mediator;
  const logger = new MemoryLogger();
  const work: Work = { ...noWork, readWorksheet: async () => ({ items: [] }), diagnoseSheet: over.diagnose };
  const worker = new JobWorker({ mediator, work, kids: kidsThere, logger });
  const ends: unknown[] = [];
  const finished = new Promise<void>((resolve) =>
    worker.start('kim-check', 'job-8', (end) => {
      ends.push(end);
      if (end) resolve();
    }),
  );
  return { worker, sent, titles, logger, ends, finished };
}

test('after the check a second call diagnoses the wrong tasks, then the job ends as checked', async () => {
  const w = await checkWith({ diagnose: async () => ({ items: [] }) });
  await w.finished;
  assert.deepEqual(w.sent, [
    'StartJobRun',
    'GetWorksheetCheckPrompt',
    'RecordWorksheetCheck',
    'GetSheetDiagnosisPrompt',
    'RecordSheetDiagnosis',
    'FinishCheckJob',
  ]);
  assert.deepEqual(w.titles, ['Blatt M2B: 1 von 4 richtig']);
});

test('the saved check is announced while the diagnosis is still running, the job ends once after it', async () => {
  let answer: (data: Record<string, unknown>) => void = () => {};
  const w = await checkWith({ diagnose: () => new Promise((resolve) => (answer = resolve)) });
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(w.sent.includes('RecordWorksheetCheck') && !w.sent.includes('FinishCheckJob'));
  assert.deepEqual(w.ends, [undefined]);
  answer({ items: [] });
  await w.finished;
  assert.deepEqual(w.ends, [undefined, { kind: 'worksheet-check', outcome: 'done' }]);
});

test('a failed diagnosis only leaves a warning: the sheet stays checked', async () => {
  const w = await checkWith({ diagnose: () => Promise.reject(new KidError('zu lange')) });
  await w.finished;
  assert.ok(!w.sent.includes('RecordSheetDiagnosis') && !w.sent.includes('FailWorksheetCheck'));
  assert.deepEqual(w.titles, ['Blatt M2B: 1 von 4 richtig']);
  const warning = w.logger.entries.find((e) => e.event === 'job.diagnosis.failed');
  assert.equal(warning?.level, 'warn');
});

test('after a restart a checked sheet is not read again, only diagnosed', async () => {
  const w = await checkWith({ alreadyChecked: true, diagnose: async () => ({ items: [] }) });
  await w.finished;
  assert.ok(!w.sent.includes('RecordWorksheetCheck'));
  assert.ok(w.sent.includes('RecordSheetDiagnosis'));
});

test('without wrong maths tasks Claude is not asked a second time', async () => {
  const w = await checkWith({ nothingToDiagnose: true, diagnose: noWork.diagnoseSheet });
  await w.finished;
  assert.ok(!w.sent.includes('RecordSheetDiagnosis'));
  assert.ok(!w.logger.entries.some((e) => e.event === 'job.diagnosis.failed'));
});

test('cancelling during the diagnosis saves none and logs no failure', async () => {
  const w = await checkWith({
    diagnose: (_kidId, _sheet, listener) =>
      new Promise((_resolve, reject) =>
        listener.signal.addEventListener('abort', () => reject(new KidError('Abgebrochen.'))),
      ),
  });
  await new Promise((r) => setTimeout(r, 20));
  w.worker.cancel('kim-check', 'job-8');
  await w.finished;
  assert.ok(!w.sent.includes('RecordSheetDiagnosis'));
  assert.ok(!w.logger.entries.some((e) => e.event === 'job.diagnosis.failed'));
});

async function searchWorker(search: () => Promise<Record<string, unknown>>, found: string[] | Error) {
  const { StartJobRunCommand } = await import('../../application/jobs/commands/StartJobRun.ts');
  const { FailJobCommand } = await import('../../application/jobs/commands/FailJob.ts');
  const { RecordSourceFindsCommand } = await import('../../application/sources/commands/RecordSourceFinds.ts');
  const { GetSourceSearchPromptQuery } = await import('../../application/sources/queries/GetSourceSearchPrompt.ts');
  const sent: string[] = [];
  const mediator = {
    send: async (type: { name: string }, input: { jobId?: string; error?: string }) => {
      sent.push(type.name + (type.name === 'ApproveJob' || type.name === 'FailJob' ? ':' + (input.jobId ?? '') : ''));
      if (type === StartJobRunCommand) return job('job-6', { kind: 'source-search', search: { gap: 'Brüche' } });
      if (type === GetSourceSearchPromptQuery) return { subject: 'Mathe', gap: 'Brüche', avoid: [] };
      if (type === RecordSourceFindsCommand) {
        if (found instanceof Error) throw found;
        return found;
      }
      if (type === FailJobCommand) return true;
      return false;
    },
  } as unknown as Mediator;
  const work: Work = { ...noWork, searchSources: search };
  const worker = new JobWorker({ mediator, work, kids: kidsThere, logger: new MemoryLogger() });
  const ends: unknown[] = [];
  await new Promise<void>((resolve) =>
    worker.start('kim-search', 'job-6', (end) => {
      ends.push(end);
      if (end) resolve();
    }),
  );
  return { sent, ends };
}

test('a source search records its finds and offers each to the adults profile', async () => {
  const w = await searchWorker(async () => ({ finds: [] }), ['job-7', 'job-8']);
  assert.deepEqual(w.sent, [
    'StartJobRun',
    'GetSourceSearchPrompt',
    'RecordSourceFinds',
    'ApproveJob:job-7',
    'ApproveJob:job-8',
  ]);
  assert.deepEqual(w.ends.at(-1), { kind: 'source-search', outcome: 'done' });
});

test('a failed source search or an answer the app cannot keep ends as a failed job', async () => {
  const failedCall = await searchWorker(() => Promise.reject(new KidError('Claude hat aufgehört.')), []);
  assert.deepEqual(failedCall.sent, ['StartJobRun', 'GetSourceSearchPrompt', 'FailJob:job-6']);
  const refused = await searchWorker(async () => ({}), new KidError('Das Fach gibt es nicht mehr.'));
  assert.deepEqual(refused.sent.at(-1), 'FailJob:job-6');
  assert.deepEqual(refused.ends.at(-1), { kind: 'source-search', outcome: 'failed' });
});

async function lessonWorker(write: () => Promise<Record<string, unknown>>, recorded: boolean | Error) {
  const { StartJobRunCommand } = await import('../../application/jobs/commands/StartJobRun.ts');
  const { FailJobCommand } = await import('../../application/jobs/commands/FailJob.ts');
  const { RecordLessonDraftCommand } = await import('../../application/lessons/commands/RecordLessonDraft.ts');
  const { GetLessonPromptQuery } = await import('../../application/lessons/queries/GetLessonPrompt.ts');
  const sent: string[] = [];
  const mediator = {
    send: async (type: { name: string }, input: { jobId?: string }) => {
      sent.push(type.name + (type.name === 'ApproveJob' || type.name === 'FailJob' ? ':' + (input.jobId ?? '') : ''));
      const request = { objective: 'Brüche addieren', reason: 'neu' };
      if (type === StartJobRunCommand) return job('job-l', { kind: 'lesson', lesson: { request } });
      if (type === GetLessonPromptQuery) return { subject: 'Mathe', topic: 'Brüche', math: true, sources: [] };
      if (type === RecordLessonDraftCommand) {
        if (recorded instanceof Error) throw recorded;
        return recorded;
      }
      if (type === FailJobCommand) return true;
      return false;
    },
  } as unknown as Mediator;
  const work: Work = { ...noWork, writeLesson: write };
  const worker = new JobWorker({ mediator, work, kids: kidsThere, logger: new MemoryLogger() });
  const ends: unknown[] = [];
  await new Promise<void>((resolve) =>
    worker.start('kim-lesson', 'job-l', (end) => {
      ends.push(end);
      if (end) resolve();
    }),
  );
  return { sent, ends };
}

test('a lesson job writes the lesson, records its draft and offers it for approval', async () => {
  const w = await lessonWorker(async () => ({ title: 'Brüche' }), true);
  assert.deepEqual(w.sent, ['StartJobRun', 'GetLessonPrompt', 'RecordLessonDraft', 'ApproveJob:job-l']);
  assert.deepEqual(w.ends.at(-1), { kind: 'lesson', outcome: 'done' });
});

test('a lesson the app cannot keep ends as a failed job', async () => {
  const refused = await lessonWorker(async () => ({}), new KidError('Die Lektion hat keine Frage.'));
  assert.deepEqual(refused.sent.at(-1), 'FailJob:job-l');
  assert.deepEqual(refused.ends.at(-1), { kind: 'lesson', outcome: 'failed' });
});

test('a reference job writes the sheet, records its draft and offers it for approval', async () => {
  const { StartJobRunCommand } = await import('../../application/jobs/commands/StartJobRun.ts');
  const { RecordReferenceDraftCommand } = await import('../../application/lessons/commands/RecordReferenceDraft.ts');
  const { GetReferencePromptQuery } = await import('../../application/lessons/queries/GetReferencePrompt.ts');
  const sent: string[] = [];
  const mediator = {
    send: async (type: { name: string }, input: { jobId?: string }) => {
      sent.push(type.name + (type.name === 'ApproveJob' ? ':' + (input.jobId ?? '') : ''));
      if (type === StartJobRunCommand)
        return job('job-r', { kind: 'reference', reference: { request: { reason: 'neu' }, lessonIds: [] } });
      if (type === GetReferencePromptQuery) return { subject: 'Mathe', topic: 'Brüche', math: true, sources: [] };
      if (type === RecordReferenceDraftCommand) return true;
      return false;
    },
  } as unknown as Mediator;
  const work: Work = { ...noWork, writeReference: async () => ({ title: 'Brüche' }) };
  const worker = new JobWorker({ mediator, work, kids: kidsThere, logger: new MemoryLogger() });
  const ends: unknown[] = [];
  await new Promise<void>((resolve) =>
    worker.start('kim-reference', 'job-r', (end) => {
      ends.push(end);
      if (end) resolve();
    }),
  );
  assert.deepEqual(sent, ['StartJobRun', 'GetReferencePrompt', 'RecordReferenceDraft', 'ApproveJob:job-r']);
  assert.deepEqual(ends.at(-1), { kind: 'reference', outcome: 'done' });
});

test('a homework photo is read like material and recorded as a transcription', async () => {
  const sent: string[] = [];
  const answers: unknown[] = [];
  const mediator = {
    send: async (type: { name: string }, input: { answer?: unknown }) => {
      sent.push(type.name);
      if (type.name === 'StartJobRun') return job('job-h', { kind: 'photo-reading', homework: {} });
      if (type.name === 'GetMaterialPrompt') return {};
      if (type.name === 'RecordHomeworkReading') return !!answers.push(input.answer);
      return false;
    },
  } as unknown as Mediator;
  const work: Work = { ...noWork, readMaterial: async () => ({ answer: { title: 'Blatt' }, pages: 2 }) };
  const worker = new JobWorker({ mediator, work, kids: kidsThere, logger: new MemoryLogger() });
  const end = await new Promise((resolve) => worker.start('kim-hw', 'job-h', (e) => e && resolve(e)));
  assert.deepEqual(sent, ['StartJobRun', 'GetMaterialPrompt', 'RecordHomeworkReading', 'ApproveJob']);
  assert.deepEqual([answers, end], [[{ title: 'Blatt' }], { kind: 'photo-reading', outcome: 'done' }]);
});
