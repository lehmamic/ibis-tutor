import type { AgentData, IAgentWork, JobListener } from '../../application/abstractions/IAgentWork.ts';
import type { IJobs, JobEnd, JobNotify } from '../../application/abstractions/IJobs.ts';
import type { IKidStore } from '../../application/abstractions/IKidStore.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { type Mediator, messageFor } from '../../application/abstractions/Mediator.ts';
import { ApproveJobCommand } from '../../application/jobs/commands/ApproveJob.ts';
import { FailJobCommand } from '../../application/jobs/commands/FailJob.ts';
import { FinishCheckJobCommand } from '../../application/jobs/commands/FinishCheckJob.ts';
import { RecordHomeworkReadingCommand } from '../../application/jobs/commands/RecordHomeworkReading.ts';
import { RecordJobProgressCommand } from '../../application/jobs/commands/RecordJobProgress.ts';
import { RecordJobResultCommand } from '../../application/jobs/commands/RecordJobResult.ts';
import { StartJobRunCommand } from '../../application/jobs/commands/StartJobRun.ts';
import { GetExercisesPromptQuery } from '../../application/jobs/queries/GetExercisesPrompt.ts';
import { GetMaterialPromptQuery } from '../../application/jobs/queries/GetMaterialPrompt.ts';
import { GetRevisionPromptQuery } from '../../application/jobs/queries/GetRevisionPrompt.ts';
import { ListOpenJobsQuery } from '../../application/jobs/queries/ListOpenJobs.ts';
import { RecordLessonDraftCommand } from '../../application/lessons/commands/RecordLessonDraft.ts';
import { RecordReferenceDraftCommand } from '../../application/lessons/commands/RecordReferenceDraft.ts';
import { GetLessonPromptQuery } from '../../application/lessons/queries/GetLessonPrompt.ts';
import { GetReferencePromptQuery } from '../../application/lessons/queries/GetReferencePrompt.ts';
import { RecordSourceFindsCommand } from '../../application/sources/commands/RecordSourceFinds.ts';
import { GetSourceSearchPromptQuery } from '../../application/sources/queries/GetSourceSearchPrompt.ts';
import { FailWorksheetCheckCommand } from '../../application/worksheets/commands/FailWorksheetCheck.ts';
import { RecordSheetDiagnosisCommand } from '../../application/worksheets/commands/RecordSheetDiagnosis.ts';
import { RecordWorksheetCheckCommand } from '../../application/worksheets/commands/RecordWorksheetCheck.ts';
import { GetSheetDiagnosisPromptQuery } from '../../application/worksheets/queries/GetSheetDiagnosisPrompt.ts';
import { GetWorksheetCheckPromptQuery } from '../../application/worksheets/queries/GetWorksheetCheckPrompt.ts';
import { KidError } from '../../domain/KidError.ts';
import { PROFILE_GONE } from '../../domain/kids/messages.ts';
import { closeRun, type JobActivity, nextProgress } from '../../domain/material/jobProgress.ts';
import type { Job, JobOutcome, JobRun } from '../../domain/material/types.ts';

export type JobWorkerDeps = {
  mediator: Mediator;
  work: Pick<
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
  kids: Pick<IKidStore, 'exists'>;
  logger: ILogger;
};

type Outcome =
  | { answer: AgentData; pages: number }
  | { error: string }
  | { checked: boolean }
  | { finds: AgentData }
  | { lesson: AgentData }
  | { reference: AgentData }
  | { homework: AgentData };

type Ending = JobEnd['outcome'] | null;

type Progress = {
  record(activity: JobActivity): Promise<void>;
  settled(): Promise<void>;
  run(): JobRun | undefined;
};

type Running = { listener: JobListener; progress: Progress; changed: () => void };

export class JobWorker implements IJobs {
  readonly #busy = new Set<string>();
  readonly #running = new Map<string, AbortController>();
  private readonly deps: JobWorkerDeps;

  constructor(deps: JobWorkerDeps) {
    this.deps = deps;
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
      if (job?.status !== 'failed') notify();
      else {
        this.deps.logger.info('jobs', 'job.tooManyAttempts', { kid: kidId, correlationId: jobId, kind: job.kind });
        notify({ kind: job.kind ?? 'material', outcome: 'failed' });
      }
      return false;
    }
    const cancel = new AbortController();
    this.#running.set(key, cancel);
    const progress = this.#progress(kidId, job, notify);
    const running: Running = {
      listener: { jobId, signal: cancel.signal, record: progress.record },
      progress,
      changed: () => notify(),
    };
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
    return { record, settled: () => chain, run: () => run };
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
    const { mediator, work } = this.deps;
    const ids = { kidId, jobId: job.id };
    try {
      if (job.kind === 'worksheet-check') return { checked: await this.#check(kidId, job, running) };
      if (job.kind === 'source-search') {
        const prompt = await mediator.send(GetSourceSearchPromptQuery, ids);
        return { finds: await work.searchSources(prompt, running.listener) };
      }
      if (job.kind === 'lesson') {
        const prompt = await mediator.send(GetLessonPromptQuery, ids);
        return { lesson: await work.writeLesson(kidId, job, prompt, running.listener) };
      }
      if (job.kind === 'reference') {
        const prompt = await mediator.send(GetReferencePromptQuery, ids);
        return { reference: await work.writeReference(kidId, job, prompt, running.listener) };
      }
      if (job.kind === 'material' || job.kind === 'photo-reading') {
        const material = await mediator.send(GetMaterialPromptQuery, ids);
        const read = await work.readMaterial(kidId, job, material, running.listener);
        return job.kind === 'photo-reading' ? { homework: read.answer } : read;
      }
      if (job.kind === 'representation') {
        const revision = await mediator.send(GetRevisionPromptQuery, ids);
        return { answer: await work.reviseRepresentation(kidId, job, revision, running.listener), pages: 1 };
      }
      const exercises = await mediator.send(GetExercisesPromptQuery, ids);
      return { answer: await work.makeExercises(kidId, exercises, running.listener), pages: 1 };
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
    if ('finds' in outcome) return this.#recordFinds(kidId, job, outcome.finds, fail);
    let recorded: boolean;
    try {
      recorded =
        'lesson' in outcome
          ? await mediator.send(RecordLessonDraftCommand, { ...ids, answer: outcome.lesson })
          : 'reference' in outcome
            ? await mediator.send(RecordReferenceDraftCommand, { ...ids, answer: outcome.reference })
            : 'homework' in outcome
              ? await mediator.send(RecordHomeworkReadingCommand, { ...ids, answer: outcome.homework })
              : await mediator.send(RecordJobResultCommand, { ...ids, ...outcome });
    } catch (e) {
      if (!(e instanceof KidError))
        this.deps.logger.error('jobs', 'job.result.notSaved', { kid: kidId, correlationId: job.id }, e);
      return fail(messageFor(e));
    }
    if (!recorded) return null;
    await this.#approve(kidId, job.id);
    return 'done';
  }

  // Why each find on its own: the adults' profile takes over every find like other material, one by one.
  async #recordFinds(
    kidId: string,
    job: Job,
    answer: AgentData,
    fail: (error: string) => Promise<Ending>,
  ): Promise<Ending> {
    let found: string[] | null;
    try {
      found = await this.deps.mediator.send(RecordSourceFindsCommand, { kidId, jobId: job.id, answer });
    } catch (e) {
      if (!(e instanceof KidError))
        this.deps.logger.error('jobs', 'job.result.notSaved', { kid: kidId, correlationId: job.id }, e);
      return fail(messageFor(e));
    }
    if (!found) return null;
    for (const id of found) await this.#approve(kidId, id);
    return 'done';
  }

  async #check(kidId: string, job: Job, running: Running): Promise<boolean> {
    const { mediator } = this.deps;
    const finish = (title?: string) => mediator.send(FinishCheckJobCommand, { kidId, jobId: job.id, title });
    const gone = () => this.deps.kids.exists(kidId).then((there) => !there);
    let checked;
    try {
      checked = await this.#readAndRecord(kidId, job, gone, running);
    } catch (e) {
      if (job.worksheetId && !(await gone()))
        await mediator
          .send(FailWorksheetCheckCommand, { kidId, sheetId: job.worksheetId, error: messageFor(e) })
          .catch((err) =>
            this.deps.logger.error('jobs', 'job.checkFailure.notSaved', { kid: kidId, correlationId: job.id }, err),
          );
      throw e;
    }
    // Why before the diagnosis: the saved check is shown at once, the second call may take minutes.
    if (checked) running.changed();
    // Why also without a new check: after a crash the sheet may be checked, but not diagnosed yet.
    await this.#diagnose(kidId, job, running);
    if (!checked) return finish();
    return finish(checked.title);
  }

  // Why no throw: the check is saved already and stays, whatever happens to the second call.
  async #diagnose(kidId: string, job: Job, running: Running): Promise<void> {
    const { mediator, work } = this.deps;
    const { listener } = running;
    if (!job.worksheetId || listener.signal.aborted) return;
    const ids = { kidId, sheetId: job.worksheetId };
    try {
      const sheet = await mediator.send(GetSheetDiagnosisPromptQuery, ids);
      if (!sheet) return;
      const answer = await work.diagnoseSheet(kidId, sheet, listener);
      await mediator.send(RecordSheetDiagnosisCommand, { ...ids, answer });
    } catch (e) {
      if (listener.signal.aborted) return;
      this.deps.logger.warn('jobs', 'job.diagnosis.failed', { kid: kidId, correlationId: job.id }, e);
    }
  }

  async #readAndRecord(kidId: string, job: Job, gone: () => Promise<boolean>, running: Running) {
    const { mediator } = this.deps;
    const sheet = await mediator.send(GetWorksheetCheckPromptQuery, { kidId, jobId: job.id });
    if (sheet.checked) return null;
    const answer = await this.deps.work.readWorksheet(kidId, sheet, running.listener);
    if (await gone()) throw new KidError(PROFILE_GONE);
    // Why only the id and the raw answer: the command reads the sheet again and judges what Claude read.
    return mediator.send(RecordWorksheetCheckCommand, { kidId, sheetId: sheet.sheetId, answer });
  }
}
