import fs from 'node:fs/promises';
import path from 'node:path';

import { AVATAR_TIME_LIMIT_SECONDS, type AvatarAnswer } from '../../../shared/views/setup.ts';
import type { IAppMode } from '../../application/abstractions/IAppMode.ts';
import type { ClaudeActivity, ClaudeReply, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type { IJobs, JobEnd, JobNotify } from '../../application/abstractions/IJobs.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { type Mediator, messageFor } from '../../application/abstractions/Mediator.ts';
import { ApproveJobCommand } from '../../application/jobs/commands/ApproveJob.ts';
import { FailJobCommand } from '../../application/jobs/commands/FailJob.ts';
import { FinishCheckJobCommand } from '../../application/jobs/commands/FinishCheckJob.ts';
import { RecordJobProgressCommand } from '../../application/jobs/commands/RecordJobProgress.ts';
import { RecordJobResultCommand } from '../../application/jobs/commands/RecordJobResult.ts';
import { StartJobRunCommand } from '../../application/jobs/commands/StartJobRun.ts';
import { GetExercisesPromptQuery } from '../../application/jobs/queries/GetExercisesPrompt.ts';
import { GetMaterialPromptQuery } from '../../application/jobs/queries/GetMaterialPrompt.ts';
import { ListOpenJobsQuery } from '../../application/jobs/queries/ListOpenJobs.ts';
import { FailWorksheetCheckCommand } from '../../application/worksheets/commands/FailWorksheetCheck.ts';
import { RecordWorksheetCheckCommand } from '../../application/worksheets/commands/RecordWorksheetCheck.ts';
import { GetWorksheetCheckPromptQuery } from '../../application/worksheets/queries/GetWorksheetCheckPrompt.ts';
import { KidError } from '../../domain/KidError.ts';
import { closeRun, type JobActivity, nextProgress } from '../../domain/material/jobProgress.ts';
import type { Job, JobOutcome, JobRun } from '../../domain/material/types.ts';
import { safeSvg } from '../../domain/svg.ts';
import { jsonFromText } from '../claude/claude.ts';
import { kidExists, kidFolder } from '../persistence/storage.ts';
import { readScan } from '../worksheets/worksheetCheck.ts';
import { PROFILE_GONE } from './JsonJobRepository.ts';
import { materialPages, materialTime } from './pdfPages.ts';
import { AVATAR_INSTRUCTIONS, chosenText, exercisesInstructions, MATERIAL_INSTRUCTIONS } from './prompts.ts';

export type JobRunnerDeps = {
  claude: IClaudeRunner;
  mode: IAppMode;
  mediator: Mediator;
  logger: ILogger;
};

type Outcome = { answer: Record<string, unknown>; pages: number } | { error: string } | { checked: boolean };

type Ending = JobEnd['outcome'] | null;

type Progress = {
  record(activity: JobActivity): Promise<void>;
  onActivity(activity: ClaudeActivity): void;
  settled(): Promise<void>;
  run(): JobRun | undefined;
};

type Running = { signal: AbortSignal; progress: Progress };

export class JobRunner implements IJobs {
  readonly #busy = new Set<string>();
  readonly #running = new Map<string, AbortController>();
  #avatar: AbortController | null = null;
  private readonly deps: JobRunnerDeps;

  constructor(deps: JobRunnerDeps) {
    this.deps = deps;
  }

  async drawAvatar(description: string, folder: string): Promise<AvatarAnswer> {
    this.#avatar?.abort();
    const drawing = new AbortController();
    this.#avatar = drawing;
    try {
      const result = await this.deps.claude.ask({
        kind: 'avatar',
        instructions: AVATAR_INSTRUCTIONS,
        prompt: 'Beschreibung: ' + String(description).slice(0, 300),
        folder,
        tools: [],
        timeLimitMs: AVATAR_TIME_LIMIT_SECONDS * 1000,
        signal: drawing.signal,
      });
      if (!result.ok) return { ok: false, reason: result.reason };
      const svg = safeSvg(result.text);
      if (svg) return { ok: true, svg };
      this.deps.logger.warn('claude', 'avatar.badAnswer', { length: result.text.length });
      return { ok: false, reason: 'badAnswer' };
    } finally {
      if (this.#avatar === drawing) this.#avatar = null;
    }
  }

  cancelAvatar(): void {
    this.#avatar?.abort();
  }

  start(kidId: string, jobId: string, notify: JobNotify): void {
    this.#run(kidId, jobId, notify).catch((e) =>
      this.deps.logger.error('jobs', 'job.notStarted', { kid: kidId, correlationId: jobId }, e),
    );
  }

  cancel(kidId: string, jobId: string): void {
    this.#running.get(kidId + '/' + jobId)?.abort();
  }

  busyJobs(): number {
    return this.#busy.size;
  }

  async resumeJobs(notify: (kidId: string, jobId: string, end?: JobEnd) => void): Promise<number> {
    let resumed = 0;
    for (const { kidId, resume } of await this.deps.mediator.send(ListOpenJobsQuery, {})) {
      for (const jobId of resume) if (await this.#run(kidId, jobId, (end) => notify(kidId, jobId, end))) resumed++;
    }
    return resumed;
  }

  async approveWaiting(notify: () => void): Promise<number> {
    let approved = 0;
    for (const { kidId, approve } of await this.deps.mediator.send(ListOpenJobsQuery, {})) {
      for (const jobId of approve) if (await this.#approve(kidId, jobId)) approved++;
    }
    if (approved) notify();
    return approved;
  }

  #approve(kidId: string, jobId: string): Promise<boolean> {
    return this.deps.mediator.send(ApproveJobCommand, { kidId, jobId }).catch((e) => {
      this.deps.logger.error('jobs', 'job.autoApprove.failed', { kid: kidId, correlationId: jobId }, e);
      return false;
    });
  }

  async #run(kidId: string, jobId: string, notify: JobNotify): Promise<boolean> {
    const key = kidId + '/' + jobId;
    if (this.#busy.has(key)) return false;
    this.#busy.add(key);
    const job = await this.deps.mediator.send(StartJobRunCommand, { kidId, jobId }).catch((e: unknown) => {
      if (!(e instanceof KidError))
        this.deps.logger.error('jobs', 'job.notStarted', { kid: kidId, correlationId: jobId }, e);
      return null;
    });
    if (job?.status !== 'running') {
      this.#busy.delete(key);
      notify();
      return false;
    }
    const cancel = new AbortController();
    this.#running.set(key, cancel);
    const running: Running = { signal: cancel.signal, progress: this.#progress(kidId, job, notify) };
    let ending: Ending = null;
    const done = () => {
      this.#busy.delete(key);
      this.#running.delete(key);
      this.#logFinished(kidId, job, running.progress.run(), ending, cancel.signal.aborted);
      notify(ending ? { kind: job.kind ?? 'material', outcome: ending } : undefined);
    };
    this.deps.logger.info('jobs', 'job.started', { kid: kidId, correlationId: jobId, kind: job.kind });
    // Why busy until saved: moving the data folder waits for busy jobs.
    void this.#outcome(kidId, job, running)
      .then(async (outcome) => {
        await running.progress.settled();
        ending = await this.#report(kidId, job, outcome);
      })
      .catch((e: unknown) => {
        if (!(e instanceof KidError))
          this.deps.logger.error('jobs', 'job.notSaved', { kid: kidId, correlationId: jobId }, e);
      })
      .finally(done);
    return true;
  }

  // Why one write at a time: each step is saved in the order Claude did it, and a failed write only loses a step.
  #progress(kidId: string, job: Job, notify: JobNotify): Progress {
    const kind = job.kind ?? 'material';
    let run = job.run;
    let chain = Promise.resolve();
    const record = (activity: JobActivity) => {
      const next = run && nextProgress(kind, run, activity, new Date().toISOString());
      if (!next) return chain;
      run = next;
      chain = chain
        .then(() => this.deps.mediator.send(RecordJobProgressCommand, { kidId, jobId: job.id, activity }))
        .then((saved) => {
          if (saved) notify();
        })
        .catch((e: unknown) =>
          this.deps.logger.warn('jobs', 'job.progress.notSaved', { kid: kidId, correlationId: job.id }, e),
        );
      return chain;
    };
    return { record, onActivity: (activity) => void record(activity), settled: () => chain, run: () => run };
  }

  #logFinished(kidId: string, job: Job, run: JobRun | undefined, ending: Ending, cancelled: boolean): void {
    const kind = job.kind ?? 'material';
    const doneOutcome: JobOutcome = kind === 'worksheet-check' ? 'checked' : 'read';
    const outcome: JobOutcome = cancelled ? 'cancelled' : ending === 'done' ? doneOutcome : 'failed';
    const timing = run ? closeRun(kind, run, outcome, job.attempts ?? 1, new Date().toISOString()) : null;
    this.deps.logger.info('jobs', 'job.finished', {
      kid: kidId,
      correlationId: job.id,
      kind,
      outcome,
      ...(timing
        ? {
            durationMs: timing.totalMs,
            pages: timing.pages,
            files: timing.files,
            ...Object.fromEntries(timing.steps.map((step) => [step.step + 'Ms', step.ms])),
          }
        : {}),
    });
  }

  async #outcome(kidId: string, job: Job, running: Running): Promise<Outcome> {
    try {
      if (job.kind === 'worksheet-check') return { checked: await this.#check(kidId, job, running) };
      const { answer, pages } =
        job.kind === 'material'
          ? await this.#materialAnswer(kidId, job, running)
          : { answer: await this.#exercisesAnswer(kidId, job, running), pages: 1 };
      const data = answer.ok ? jsonFromText(answer.text) : null;
      if (!data) return { error: answer.ok ? 'Claude hat kein lesbares Ergebnis geliefert.' : answer.error };
      return { answer: data, pages };
    } catch (e) {
      // Why: the inbox shows only messages written for people (KidError); the rest goes to the log.
      if (!(e instanceof KidError))
        this.deps.logger.error('jobs', 'job.failed', { kid: kidId, correlationId: job.id, kind: job.kind }, e);
      return { error: messageFor(e) };
    }
  }

  // Why a job the kid cancelled ends without a notice: the kid did it and knows.
  async #report(kidId: string, job: Job, outcome: Outcome): Promise<Ending> {
    if ('checked' in outcome) return outcome.checked ? 'done' : null;
    const { mediator } = this.deps;
    const ids = { kidId, jobId: job.id };
    const fail = async (error: string): Promise<Ending> =>
      (await mediator.send(FailJobCommand, { ...ids, error })) ? 'failed' : null;
    if ('error' in outcome) return fail(outcome.error);
    let recorded: boolean;
    try {
      recorded = await mediator.send(RecordJobResultCommand, { ...ids, ...outcome });
    } catch (e) {
      if (!(e instanceof KidError))
        this.deps.logger.error('jobs', 'job.result.notSaved', { kid: kidId, correlationId: job.id }, e);
      return fail(messageFor(e));
    }
    if (!recorded) return null;
    await this.#approve(kidId, job.id);
    return 'done';
  }

  async #check(kidId: string, job: Job, running: Running): Promise<boolean> {
    const { mediator } = this.deps;
    const finish = (title?: string) => mediator.send(FinishCheckJobCommand, { kidId, jobId: job.id, title });
    const gone = () => kidExists(kidId).then((there) => !there);
    let checked;
    try {
      checked = await this.#readAndRecord(kidId, job, gone, running);
    } catch (e) {
      // Why not when cancelled: a cancel stops the check, it does not throw away the kid's scan.
      if (job.worksheetId && !running.signal.aborted && !(await gone()))
        await mediator
          .send(FailWorksheetCheckCommand, { kidId, sheetId: job.worksheetId, error: messageFor(e) })
          .catch((err) =>
            this.deps.logger.error('jobs', 'job.checkFailure.notSaved', { kid: kidId, correlationId: job.id }, err),
          );
      throw e;
    }
    if (!checked) return finish();
    const { code, counted } = checked;
    const { right, total, unsure } = counted;
    return finish(`Blatt ${code}: ${right} von ${total} richtig${unsure.length ? `, ${unsure.length} unklar` : ''}`);
  }

  async #readAndRecord(kidId: string, job: Job, gone: () => Promise<boolean>, running: Running) {
    const { mediator } = this.deps;
    const sheet = await mediator.send(GetWorksheetCheckPromptQuery, { kidId, jobId: job.id });
    if (sheet.checked) return null;
    const result = await readScan(kidId, sheet, this.deps.claude, this.#listen(running));
    const answer = result.ok ? jsonFromText(result.text) : null;
    if (!answer) throw new KidError(result.ok ? 'Claude konnte das Foto nicht lesen.' : result.error);
    if (await gone()) throw new KidError(PROFILE_GONE);
    // Why only the id and the raw answer: the command reads the sheet again and judges what Claude read.
    const counted = await mediator.send(RecordWorksheetCheckCommand, { kidId, sheetId: sheet.sheetId, answer });
    return counted ? { code: sheet.code, counted } : null;
  }

  #listen({ signal, progress }: Running) {
    return { signal, onActivity: progress.onActivity };
  }

  async #materialAnswer(kidId: string, job: Job, running: Running): Promise<{ answer: ClaudeReply; pages: number }> {
    const { mediator, claude } = this.deps;
    const folder = kidFolder(kidId);
    const material = await mediator.send(GetMaterialPromptQuery, { kidId, jobId: job.id });
    const prompt = `${JSON.stringify(material.context)}${chosenText(job)}\n\n`;
    if (job.text) {
      const answer = await claude.ask({
        kind: 'material',
        instructions: MATERIAL_INSTRUCTIONS,
        prompt: `${prompt}Material as text (typed by the kid or the parents):\n${job.text}`,
        folder,
        tools: ['Skill'],
        ...this.#listen(running),
      });
      return { answer, pages: 1 };
    }
    const files = material.files.map((f) => path.basename(f));
    for (const file of files) {
      try {
        await fs.access(path.join(folder, 'material', file));
      } catch {
        throw new KidError(
          files.length > 1
            ? 'Eine der Dateien ist nicht mehr da. Lade das Material bitte nochmals hoch.'
            : 'Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch.',
        );
      }
    }
    const pages = await materialPages(kidId, files);
    await running.progress.record({ type: 'files', files, pages });
    const list = files.map((f) => 'material/' + f).join('\n');
    const answer = await claude.ask({
      kind: 'material',
      instructions: MATERIAL_INSTRUCTIONS,
      prompt:
        files.length > 1
          ? `${prompt}Files (uploaded together: one material, read all of them and give one answer):\n${list}`
          : `${prompt}File: ${list}`,
      folder,
      tools: ['Read', 'Skill'],
      timeLimitMs: materialTime(pages),
      ...this.#listen(running),
    });
    return { answer, pages };
  }

  async #exercisesAnswer(kidId: string, job: Job, running: Running): Promise<ClaudeReply> {
    const { age, ...prompt } = await this.deps.mediator.send(GetExercisesPromptQuery, { kidId, jobId: job.id });
    return this.deps.claude.ask({
      kind: 'exercises',
      instructions: exercisesInstructions(age, prompt.topic),
      prompt: JSON.stringify(prompt),
      folder: kidFolder(kidId),
      tools: ['Skill'],
      ...this.#listen(running),
    });
  }
}
