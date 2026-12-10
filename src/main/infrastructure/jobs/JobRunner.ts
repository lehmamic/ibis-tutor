import fs from 'node:fs/promises';
import path from 'node:path';

import type { AvatarAnswer } from '../../../shared/views/setup.ts';
import type { IAppMode } from '../../application/abstractions/IAppMode.ts';
import type { ClaudeReply, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type { IJobs } from '../../application/abstractions/IJobs.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { type Mediator, messageFor } from '../../application/abstractions/Mediator.ts';
import { ApproveJobCommand } from '../../application/jobs/commands/ApproveJob.ts';
import { FailJobCommand } from '../../application/jobs/commands/FailJob.ts';
import { FinishCheckJobCommand } from '../../application/jobs/commands/FinishCheckJob.ts';
import { RecordJobResultCommand } from '../../application/jobs/commands/RecordJobResult.ts';
import { StartJobRunCommand } from '../../application/jobs/commands/StartJobRun.ts';
import type { Reading } from '../../application/jobs/recognise.ts';
import { FailWorksheetCheckCommand } from '../../application/worksheets/commands/FailWorksheetCheck.ts';
import { RecordWorksheetCheckCommand } from '../../application/worksheets/commands/RecordWorksheetCheck.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Profile, Subject } from '../../domain/kids/types.ts';
import type { Job } from '../../domain/material/types.ts';
import { safeSvg } from '../../domain/svg.ts';
import { liveScope, liveTopics, sameTopic } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { Worksheet } from '../../domain/worksheets/Worksheet.ts';
import { jsonFromText } from '../claude/claude.ts';
import { clean } from '../claude/clean.ts';
import { kidExists, kidFolder, listKids, readKidFile, recentSessions } from '../persistence/storage.ts';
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
  private readonly deps: JobRunnerDeps;

  constructor(deps: JobRunnerDeps) {
    this.deps = deps;
  }

  async drawAvatar(description: string, folder: string): Promise<AvatarAnswer> {
    const result = await this.deps.claude.ask({
      instructions: AVATAR_INSTRUCTIONS,
      prompt: 'Beschreibung: ' + String(description).slice(0, 300),
      folder,
      tools: [],
    });
    if (!result.ok) return result;
    const svg = safeSvg(result.text);
    return svg ? { ok: true, svg } : { ok: false, error: 'Das Bild von Claude war nicht in Ordnung.' };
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
      // Why: older profiles of the folder are not used in this mode.
      if (!this.deps.mode.isAdultProfile(kid.id)) continue;
      for (const job of await inbox(kid.id)) {
        if (job.status !== 'waiting' || job.kind === 'worksheet-check') continue;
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
      const pages =
        job.kind === 'material' && !job.text ? await materialPages(kidId, await materialFiles(kidId, job)) : 1;
      const answer =
        job.kind === 'material'
          ? await this.#materialAnswer(kidId, job, pages)
          : await this.#exercisesAnswer(kidId, job);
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

  async #materialAnswer(kidId: string, job: Job, pages: number): Promise<ClaudeReply> {
    const folder = kidFolder(kidId);
    const subjects: Subject[] = await readKidFile(kidId, 'subjects.json', []);
    const goals = (await readKidFile(kidId, 'goals.json', [])).filter((g) => g.status === 'active');
    const all: TopicProps[] = await readKidFile(kidId, 'topics.json', []);
    // Why: merged topics are only pointers, Claude must never see them.
    const topics = liveTopics(all);
    const context = JSON.stringify({
      subjects: subjects.map((s) => ({ id: s.id, name: s.name })),
      topics: topics.map((t) => ({
        id: t.id,
        subject: t.subject,
        name: t.name,
        ...(t.status === 'done' ? { done: true } : {}),
      })),
      goals: goals.map((g) => ({
        id: g.id,
        title: g.title,
        subject: g.subject,
        date: g.targetDate,
        // Why `all`, not `topics`: a merged id must lead on to the topic it went into.
        ...(g.topicIds?.length && liveScope(all, g.topicIds).length
          ? { topicIds: liveScope(all, g.topicIds) }
          : { notes: g.topics }),
      })),
    });
    const prompt = `${context}${chosenText(job)}\n\n`;
    const ask = this.deps.claude;
    if (job.text)
      return ask.ask({
        instructions: MATERIAL_INSTRUCTIONS,
        prompt: `${prompt}Material as text (typed by the kid or the parents):\n${job.text}`,
        folder,
        tools: ['Skill'],
      });
    const files = await materialFiles(kidId, job);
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
    const list = files.map((f) => 'material/' + f).join('\n');
    return ask.ask({
      instructions: MATERIAL_INSTRUCTIONS,
      prompt:
        files.length > 1
          ? `${prompt}Files (uploaded together: one material, read all of them and give one answer):\n${list}`
          : `${prompt}File: ${list}`,
      folder,
      tools: ['Read', 'Skill'],
      timeLimitMs: materialTime(pages),
    });
  }

  async #exercisesAnswer(kidId: string, job: Job): Promise<ClaudeReply> {
    const subjects: Subject[] = await readKidFile(kidId, 'subjects.json', []);
    const subject = subjects.find((s) => s.id === job.subjectId);
    if (!subject) throw new KidError('Das Fach gibt es nicht mehr.');
    const profile = await readKidFile(kidId, 'profile.json', {} as Profile);
    const all: TopicProps[] = await readKidFile(kidId, 'topics.json', []);
    const topic = canonical(all, job.topicId);
    if (job.topicId && !topic) throw new KidError('Das Thema gibt es nicht mehr.');
    const fits = (x: { subject: string; topicId?: string }) =>
      x.subject === subject.id && (!topic || sameTopic(all, x.topicId, topic.id));
    const words = (await readKidFile(kidId, 'words.json', [])).filter(fits).slice(0, 60);
    const tasks = (await readKidFile(kidId, 'tasks.json', [])).filter(fits).slice(0, 20);
    const blocks = topic ? await topicBlocks(kidId, subject, topic.id, all) : subject.stumblingBlocks;
    const prompt = JSON.stringify({
      subject: subject.name,
      ...(topic ? { topic: topic.name } : {}),
      stumblingBlocks: blocks,
      words: words.map((w) => [w.question, w.answer]),
      earlierTasks: tasks.map((t) => t.question),
    });
    return this.deps.claude.ask({
      instructions: exercisesInstructions(profile.age || 11, topic?.name),
      prompt,
      folder: kidFolder(kidId),
      tools: ['Skill'],
    });
  }
}

async function materialFiles(kidId: string, job: Job): Promise<string[]> {
  const entry = job.materialId
    ? (await readKidFile(kidId, 'material.json', [])).find((e) => e.id === job.materialId)
    : undefined;
  const files = (entry?.files.length ? entry.files : job.file ? [job.file] : []).map((f) => path.basename(f));
  if (!files.length) throw new KidError('Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch.');
  return files;
}

async function topicBlocks(kidId: string, subject: Subject, topicId: string, topics: TopicProps[]): Promise<string[]> {
  const [tasks, words, sessions] = await Promise.all([
    readKidFile(kidId, 'tasks.json', []),
    readKidFile(kidId, 'words.json', []),
    recentSessions(kidId, 30),
  ]);
  const inTopic = (id?: string) => sameTopic(topics, id, topicId);
  const fromMaterial = (await inbox(kidId))
    .filter((j) => j.status === 'approved' && inTopic(j.topicId))
    .flatMap((j) => j.result?.stumblingBlocks ?? [])
    .filter((b) => subject.stumblingBlocks.includes(b));
  const ids = new Set([...tasks, ...words].filter((x) => inTopic(x.topicId)).map((x) => x.id));
  const fromPractice = sessions
    .flatMap((s) => s.tasks)
    .filter((x) => !x.correct && x.tag && ids.has(x.taskId ?? x.wordId ?? ''))
    .map((x) => x.tag!);
  return [...new Set([...fromMaterial, ...fromPractice])].slice(0, 6);
}
