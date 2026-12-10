import fs from 'node:fs/promises';
import path from 'node:path';

import type { AvatarAnswer } from '../../../shared/views/setup.ts';
import type { IAppMode } from '../../application/abstractions/IAppMode.ts';
import type { ClaudeReply, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type { IJobs } from '../../application/abstractions/IJobs.ts';
import { KidError, messageFor } from '../../domain/KidError.ts';
import type { Profile, Subject } from '../../domain/kids/types.ts';
import type { Job } from '../../domain/material/types.ts';
import { safeSvg } from '../../domain/svg.ts';
import { liveScope, liveTopics, sameTopic } from '../../domain/topics/scope.ts';
import { canonical, cleanName } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import type { WorksheetItemResult } from '../../domain/worksheets/types.ts';
import { type CheckCount, Worksheet } from '../../domain/worksheets/Worksheet.ts';
import { jsonFromText } from '../claude/claude.ts';
import { clean } from '../claude/clean.ts';
import { findTopic, readTopics } from '../content/topics.ts';
import { eventLog } from '../events/JsonlEventLog.ts';
import {
  kidExists,
  kidFolder,
  listKids,
  locked,
  practiceLock,
  readKidFile,
  recentSessions,
} from '../persistence/storage.ts';
import { readWorksheet } from '../worksheets/JsonWorksheetRepository.ts';
import { readScan } from '../worksheets/worksheetCheck.ts';
import { inbox, readJob, saveJob } from './JsonJobRepository.ts';
import { materialPages, materialTime } from './pdfPages.ts';
import { AVATAR_INSTRUCTIONS, chosenText, exercisesInstructions, MATERIAL_INSTRUCTIONS } from './prompts.ts';

// Why a limit: resumeJobs() restarts interrupted jobs, and a job that crashes the app must not do that forever.
const MAX_ATTEMPTS = 3;

export type JobRunnerDeps = {
  claude: IClaudeRunner;
  mode: IAppMode;
  approve: (kidId: string, jobId: string) => Promise<boolean>;
  recordCheck: (kidId: string, sheetId: string, items: WorksheetItemResult[]) => Promise<CheckCount | null>;
  failCheck: (kidId: string, sheetId: string, error: string) => Promise<unknown>;
};

const saveJobLocked = (kidId: string, job: Job) => locked(practiceLock(kidId), () => saveJob(kidId, job));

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
      .then((job) => (job?.status === 'running' ? this.#run(kidId, job, notify) : undefined))
      .catch((e) => console.error('[jobs] not started', jobId, e));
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
        if ((job.attempts || 0) >= MAX_ATTEMPTS) {
          Object.assign(job, {
            status: 'failed',
            error: 'Das hat mehrmals nicht geklappt. Versuch es später nochmals.',
          });
          await saveJobLocked(kid.id, job);
          notify(kid.id);
          continue;
        }
        resumed++;
        this.#run(kid.id, job, () => notify(kid.id)).catch(() => {});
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
    return this.deps.approve(kidId, jobId).catch((e) => {
      console.error('[jobs] auto approve failed', e);
      return false;
    });
  }

  async #run(kidId: string, job: Job, notify: () => void): Promise<void> {
    const key = kidId + '/' + job.id;
    if (this.#busy.has(key)) return;
    this.#busy.add(key);
    // Why the fallback: jobs from older versions have no kind.
    const kind = job.kind ?? (job.file || job.text ? 'material' : 'exercises');
    try {
      job.attempts = (job.attempts || 0) + 1;
      job.status = 'running';
      delete job.error;
      // Why before Claude starts: after a crash the job is still "running" on disk and resumeJobs() starts it again.
      await saveJobLocked(kidId, job);
      if (kind === 'worksheet-check') return await this.#check(kidId, job);
      const pages = kind === 'material' && !job.text ? await materialPages(kidId, await materialFiles(kidId, job)) : 1;
      const result =
        kind === 'material' ? await this.#materialAnswer(kidId, job, pages) : await this.#exercisesAnswer(kidId, job);
      const data = result.ok ? jsonFromText(result.text) : null;
      if (data) {
        Object.assign(job, {
          status: 'waiting',
          title: kind === 'material' ? String(data.title || job.title).slice(0, 120) : job.title,
          result: clean(data, pages),
        });
        if (kind === 'material') await recognise(kidId, job, data);
      } else
        Object.assign(job, {
          status: 'failed',
          error: result.ok ? 'Claude hat kein lesbares Ergebnis geliefert.' : result.error,
        });
    } catch (e) {
      // Why: the inbox shows only messages written for people (KidError); the rest goes to the log.
      if (!(e instanceof KidError)) console.error('[jobs]', job.id, e);
      Object.assign(job, { status: 'failed', error: messageFor(e) });
    } finally {
      // Why busy until saved: moving the data folder waits for busy jobs.
      try {
        await this.#finish(kidId, job, kind, notify);
      } finally {
        this.#busy.delete(key);
      }
    }
  }

  // Why kidExists: a profile deleted while Claude was working must stay deleted (no empty folder comes back).
  async #finish(kidId: string, job: Job, kind: string, notify: () => void): Promise<void> {
    if (!(await kidExists(kidId))) return notify();
    // Why the content lock: a topic merge or a move waits, or has already run.
    await locked(practiceLock(kidId), async () => {
      if (job.topicId) {
        const topic = await findTopic(kidId, job.topicId);
        if (topic && topic.subject === job.subjectId) job.topicId = topic.id;
        // Why not for exercises: they are always for one topic,
        // so a retry must fail instead of covering the whole subject.
        else if (kind !== 'exercises') delete job.topicId;
      }
      await saveJob(kidId, job);
    });
    const { mode } = this.deps;
    // Why only the adult profile: a kid's material must still wait for the parents.
    const auto =
      kind !== 'worksheet-check' && job.status === 'waiting' && mode.isAdults() && mode.isAdultProfile(kidId);
    const approved = auto && (await this.#approve(kidId, job.id));
    if (!approved && job.kind === 'material' && job.status === 'waiting')
      await eventLog.tell(kidId, {
        type: 'MaterialRead',
        title: job.title,
        subject: job.subject,
        topics: job.topics ?? [],
        tasks: job.result?.tasks.length ?? 0,
        adults: mode.isAdults(),
      });
    notify();
  }

  async #check(kidId: string, job: Job): Promise<void> {
    const file = job.worksheetId ? await readWorksheet(kidId, job.worksheetId) : null;
    if (!file) throw new KidError('Das Arbeitsblatt gibt es nicht mehr.');
    const gone = () => kidExists(kidId).then((there) => !there);
    // Why: the sheet may have been checked already before a crash.
    if (file.status === 'checked') {
      job.status = 'approved';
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
        await this.deps
          .failCheck(kidId, file.id, e instanceof Error ? e.message : String(e))
          .catch((err) => console.error('[jobs] check failed, not saved', err));
      throw e;
    }
    if (await gone()) throw new KidError('Das Profil wurde gelöscht.');
    // Why only the id: the command reads the sheet again, it may have changed meanwhile.
    const counted = await this.deps.recordCheck(kidId, file.id, items);
    if (!counted) {
      job.status = 'approved';
      return;
    }
    const { right, total, unsure } = counted;
    Object.assign(job, {
      status: 'approved',
      title: `Blatt ${file.code}: ${right} von ${total} richtig${unsure.length ? `, ${unsure.length} unklar` : ''}`,
    });
  }

  async #materialAnswer(kidId: string, job: Job, pages: number): Promise<ClaudeReply> {
    const folder = kidFolder(kidId);
    const subjects: Subject[] = await readKidFile(kidId, 'subjects.json', []);
    const goals = (await readKidFile(kidId, 'goals.json', [])).filter((g) => g.status === 'active');
    const all = await readTopics(kidId);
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
    const all = await readTopics(kidId);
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

async function recognise(kidId: string, job: Job, data: Record<string, unknown>): Promise<void> {
  const subjects: Subject[] = await readKidFile(kidId, 'subjects.json', []);
  const keepSubject = !!job.chosen && !!(job.subjectId || job.suggestedSubject);
  const keepTopic = keepSubject && job.chosen === 'topic' && !!(job.topicId || job.suggestedTopic);
  const subject = keepSubject
    ? subjects.find((s) => s.id === job.subjectId)
    : subjects.find((s) => s.id === data.subject);
  job.topics = (Array.isArray(data.topics) ? data.topics : [])
    .map((t) => String(t).trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 8);
  if (!keepSubject) {
    job.subjectId = subject?.id ?? '';
    job.subject = subject?.name ?? '';
    const suggested = typeof data.suggestedSubject === 'string' ? data.suggestedSubject.trim().slice(0, 30) : '';
    if (!subject && suggested) job.suggestedSubject = suggested;
    else delete job.suggestedSubject;
  }
  const goals = await readKidFile(kidId, 'goals.json', []);
  const goal = goals.find(
    (g) => g.id === data.goalId && g.status === 'active' && (!subject || g.subject === subject.id),
  );
  if (goal) job.goalId = goal.id;
  else delete job.goalId;
  if (keepTopic) return;
  const topics = liveTopics(await readTopics(kidId)).filter((t) => t.subject === subject?.id);
  // Why never a tag: tags are smaller than a topic.
  const name = cleanName(typeof data.suggestedTopic === 'string' ? data.suggestedTopic : '');
  const byId = canonical(await readTopics(kidId), typeof data.topic === 'string' ? data.topic : undefined);
  const topic =
    (byId?.subject === subject?.id ? byId : undefined) ??
    topics.find((t) => name && t.name.localeCompare(name, 'de', { sensitivity: 'base' }) === 0);
  if (topic && topic.subject === subject?.id) {
    job.topicId = topic.id;
    // Why keep the name: if the topic is gone by the approval, it is made again.
    job.suggestedTopic = topic.name;
  } else {
    delete job.topicId;
    if (name) job.suggestedTopic = name;
    else delete job.suggestedTopic;
  }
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
