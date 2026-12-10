import fs from 'node:fs/promises';
import path from 'node:path';

import { AVATAR_TIME_LIMIT_SECONDS, type AvatarAnswer } from '../../../shared/views/setup.ts';
import type { IAppMode } from '../../application/abstractions/IAppMode.ts';
import type { ClaudeReply, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type { IJobs } from '../../application/abstractions/IJobs.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { type Mediator, messageFor } from '../../application/abstractions/Mediator.ts';
import { autoApproves } from '../../application/jobs/autoApproval.ts';
import { ApproveJobCommand } from '../../application/jobs/commands/ApproveJob.ts';
import { FailJobCommand } from '../../application/jobs/commands/FailJob.ts';
import { FinishCheckJobCommand } from '../../application/jobs/commands/FinishCheckJob.ts';
import { RecordJobResultCommand } from '../../application/jobs/commands/RecordJobResult.ts';
import { StartJobRunCommand } from '../../application/jobs/commands/StartJobRun.ts';
import { GetExercisesPromptQuery } from '../../application/jobs/queries/GetExercisesPrompt.ts';
import { GetMaterialPromptQuery } from '../../application/jobs/queries/GetMaterialPrompt.ts';
import type { Reading } from '../../application/jobs/recognise.ts';
import { FailWorksheetCheckCommand } from '../../application/worksheets/commands/FailWorksheetCheck.ts';
import { RecordWorksheetCheckCommand } from '../../application/worksheets/commands/RecordWorksheetCheck.ts';
import { KidError } from '../../domain/KidError.ts';
import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import { safeSvg } from '../../domain/svg.ts';
import { Worksheet } from '../../domain/worksheets/Worksheet.ts';
import { jsonFromText } from '../claude/claude.ts';
import { clean } from '../claude/clean.ts';
import { kidExists, kidFolder, listKids } from '../persistence/storage.ts';
import { readWorksheet } from '../worksheets/JsonWorksheetRepository.ts';
import { readScan } from '../worksheets/worksheetCheck.ts';
import { inbox, readJob } from './JsonJobRepository.ts';
import { materialPages, materialTime } from './pdfPages.ts';
import { AVATAR_INSTRUCTIONS, chosenText, exercisesInstructions, MATERIAL_INSTRUCTIONS } from './prompts.ts';

export type JobRunnerDeps = {
  claude: IClaudeRunner;
  mode: IAppMode;
  mediator: Mediator;
  logger: ILogger;
};

type Outcome = { title?: string; result: ReturnType<typeof clean>; reading?: Reading } | { error: string };

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

const readingOf = (data: Record<string, unknown>): Reading => ({
  subject: text(data.subject),
  suggestedSubject: text(data.suggestedSubject),
  topics: Array.isArray(data.topics) ? data.topics.map(String) : [],
  goalId: text(data.goalId),
  topic: text(data.topic),
  suggestedTopic: text(data.suggestedTopic),
});

export class JobRunner implements IJobs {
  readonly #busy = new Set<string>();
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

  start(kidId: string, jobId: string, notify: () => void): void {
    readJob(kidId, jobId)
      .then((job) => (job?.status === 'running' ? this.#run(kidId, job.id, notify) : false))
      .catch((e) => this.deps.logger.error('jobs', 'job.notStarted', { kid: kidId, correlationId: jobId }, e));
  }

  inbox(kidId: string): Promise<Job[]> {
    return inbox(kidId);
  }

  busyJobs(): number {
    return this.#busy.size;
  }

  async resumeJobs(notify: (kidId: string) => void): Promise<number> {
    let resumed = 0;
    for (const kid of await listKids()) {
      for (const job of await inbox(kid.id)) {
        if (job.status !== 'running') continue;
        if (await this.#run(kid.id, job.id, () => notify(kid.id))) resumed++;
      }
    }
    return resumed;
  }

  async approveWaiting(notify: () => void): Promise<number> {
    if (!this.deps.mode.isAdults()) return 0;
    let approved = 0;
    for (const kid of await listKids()) {
      for (const job of await inbox(kid.id)) {
        if (job.status !== 'waiting' || !autoApproves(this.deps.mode, kid.id, MaterialJob.restore(kid.id, job).kind))
          continue;
        if (await this.#approve(kid.id, job.id)) approved++;
      }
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

  async #run(kidId: string, jobId: string, notify: () => void): Promise<boolean> {
    const key = kidId + '/' + jobId;
    if (this.#busy.has(key)) return false;
    this.#busy.add(key);
    const job = await this.deps.mediator.send(StartJobRunCommand, { kidId, jobId }).catch((e: unknown) => {
      if (!(e instanceof KidError))
        this.deps.logger.error('jobs', 'job.notStarted', { kid: kidId, correlationId: jobId }, e);
      return null;
    });
    const started = Date.now();
    const done = () => {
      this.#busy.delete(key);
      if (job?.status === 'running')
        this.deps.logger.info('jobs', 'job.finished', {
          kid: kidId,
          correlationId: jobId,
          kind: job.kind,
          durationMs: Date.now() - started,
        });
      notify();
    };
    if (job?.status !== 'running') {
      done();
      return false;
    }
    this.deps.logger.info('jobs', 'job.started', { kid: kidId, correlationId: jobId, kind: job.kind });
    // Why busy until saved: moving the data folder waits for busy jobs.
    void this.#outcome(kidId, job)
      .then((outcome) => this.#report(kidId, job, outcome))
      .catch((e: unknown) => {
        if (!(e instanceof KidError))
          this.deps.logger.error('jobs', 'job.notSaved', { kid: kidId, correlationId: jobId }, e);
      })
      .finally(done);
    return true;
  }

  async #outcome(kidId: string, job: Job): Promise<Outcome | null> {
    try {
      if (job.kind === 'worksheet-check') {
        await this.#check(kidId, job);
        return null;
      }
      const { answer, pages } =
        job.kind === 'material'
          ? await this.#materialAnswer(kidId, job)
          : { answer: await this.#exercisesAnswer(kidId, job), pages: 1 };
      const data = answer.ok ? jsonFromText(answer.text) : null;
      if (!data) return { error: answer.ok ? 'Claude hat kein lesbares Ergebnis geliefert.' : answer.error };
      return job.kind === 'material'
        ? { title: text(data.title), result: clean(data, pages), reading: readingOf(data) }
        : { result: clean(data, pages) };
    } catch (e) {
      // Why: the inbox shows only messages written for people (KidError); the rest goes to the log.
      if (!(e instanceof KidError))
        this.deps.logger.error('jobs', 'job.failed', { kid: kidId, correlationId: job.id, kind: job.kind }, e);
      return { error: messageFor(e) };
    }
  }

  async #report(kidId: string, job: Job, outcome: Outcome | null): Promise<void> {
    if (!outcome) return;
    const { mediator } = this.deps;
    const ids = { kidId, jobId: job.id };
    if ('error' in outcome) {
      await mediator.send(FailJobCommand, { ...ids, error: outcome.error });
      return;
    }
    try {
      await mediator.send(RecordJobResultCommand, { ...ids, ...outcome });
    } catch (e) {
      if (!(e instanceof KidError))
        this.deps.logger.error('jobs', 'job.result.notSaved', { kid: kidId, correlationId: job.id }, e);
      await mediator.send(FailJobCommand, { ...ids, error: messageFor(e) });
      return;
    }
    await this.#approve(kidId, job.id);
  }

  async #check(kidId: string, job: Job): Promise<void> {
    const { mediator } = this.deps;
    const finish = (title?: string) => mediator.send(FinishCheckJobCommand, { kidId, jobId: job.id, title });
    const file = job.worksheetId ? await readWorksheet(kidId, job.worksheetId) : null;
    if (!file) throw new KidError('Das Arbeitsblatt gibt es nicht mehr.');
    const gone = () => kidExists(kidId).then((there) => !there);
    // Why: the sheet may have been checked already before a crash.
    if (file.status === 'checked') {
      await finish();
      return;
    }
    const sheet = Worksheet.restore(kidId, file);
    let items;
    try {
      const result = await readScan(kidId, file, this.deps.claude);
      const data = result.ok ? jsonFromText(result.text) : null;
      if (!data) throw new KidError(result.ok ? 'Claude konnte das Foto nicht lesen.' : result.error);
      items = sheet.read(data);
    } catch (e) {
      if (!(await gone()))
        await mediator
          .send(FailWorksheetCheckCommand, {
            kidId,
            sheetId: file.id,
            error: e instanceof Error ? e.message : String(e),
          })
          .catch((err) =>
            this.deps.logger.error('jobs', 'job.checkFailure.notSaved', { kid: kidId, correlationId: job.id }, err),
          );
      throw e;
    }
    if (await gone()) throw new KidError('Das Profil wurde gelöscht.');
    // Why only the id: the command reads the sheet again, it may have changed meanwhile.
    const counted = await mediator.send(RecordWorksheetCheckCommand, { kidId, sheetId: file.id, items });
    if (!counted) {
      await finish();
      return;
    }
    const { right, total, unsure } = counted;
    await finish(
      `Blatt ${file.code}: ${right} von ${total} richtig${unsure.length ? `, ${unsure.length} unklar` : ''}`,
    );
  }

  async #materialAnswer(kidId: string, job: Job): Promise<{ answer: ClaudeReply; pages: number }> {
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
    });
    return { answer, pages };
  }

  async #exercisesAnswer(kidId: string, job: Job): Promise<ClaudeReply> {
    const { age, ...prompt } = await this.deps.mediator.send(GetExercisesPromptQuery, { kidId, jobId: job.id });
    return this.deps.claude.ask({
      kind: 'exercises',
      instructions: exercisesInstructions(age, prompt.topic),
      prompt: JSON.stringify(prompt),
      folder: kidFolder(kidId),
      tools: ['Skill'],
    });
  }
}
