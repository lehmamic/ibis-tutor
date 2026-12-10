// JsonJobRepository.ts – The jobs in the kid's inbox: one file per job (inbox/<id>.json), written atomically. Job
// files belong to the content lock (storage.ts): saveJob is for callers that hold it. A command's jobs are written
// when it commits (JsonJobRepository).
//
// Every job is read through here (inbox, readJob): a broken file is left out, and a job that still waits for its
// decision while its subject is not there (a hand edit, an older version) counts as one without a subject: the old
// name becomes the suggestion, so the parents give it one again. Like shared/normalize.ts for the kid files: checked
// once when read, never again where the job is used.
import fs from 'node:fs/promises';
import path from 'node:path';

import type { IJobContent } from '../../application/abstractions/IJobContent.ts';
import type { IJobRepository } from '../../application/abstractions/IJobRepository.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { KidError } from '../../domain/KidError.ts';
import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import { kidFolder, readJson, readKidFile, writeJson } from '../persistence/storage.ts';

const jobFile = (kidId: string, jobId: string) => path.join(kidFolder(kidId), 'inbox', jobId + '.json');

export const saveJob = (kidId: string, job: Job): Promise<void> => writeJson(jobFile(kidId, job.id), job);

// Two jobs started in the same millisecond must not get the same id.
let lastId = 0;
export function newJobId(): string {
  lastId = Math.max(Date.now(), lastId + 1);
  return 'job-' + lastId;
}

function normalizeJob(job: unknown, subjects: string[]): Job | null {
  const j = job as Job | null;
  if (!j || typeof j !== 'object' || typeof j.id !== 'string' || typeof j.created !== 'string') return null;
  j.subjectId = typeof j.subjectId === 'string' ? j.subjectId : '';
  j.subject = typeof j.subject === 'string' ? j.subject : '';
  if (
    j.subjectId &&
    !subjects.includes(j.subjectId) &&
    j.status !== 'approved' &&
    j.status !== 'rejected' &&
    j.kind !== 'worksheet-check'
  ) {
    if (j.subject) j.suggestedSubject = j.subject;
    j.subjectId = '';
    j.subject = '';
    delete j.topicId;
  }
  return j;
}
const subjectIds = async (kidId: string) => (await readKidFile(kidId, 'subjects.json', [])).map((s) => s.id);

export async function readJob(kidId: string, jobId: string): Promise<Job | null> {
  if (!/^job-\d+$/.test(jobId)) throw new KidError('Diesen Auftrag gibt es nicht.');
  return normalizeJob(await readJson<unknown>(jobFile(kidId, jobId), null), await subjectIds(kidId));
}

export async function inbox(kidId: string): Promise<Job[]> {
  const folder = path.join(kidFolder(kidId), 'inbox');
  let names: string[];
  try {
    names = (await fs.readdir(folder)).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  const subjects = await subjectIds(kidId);
  const list = await Promise.all(
    names.map(async (n) => normalizeJob(await readJson<unknown>(path.join(folder, n), null), subjects)),
  );
  return list.filter((j): j is Job => j !== null).sort((a, b) => b.created.localeCompare(a.created));
}

export class JsonJobRepository implements IJobRepository {
  readonly #content: Pick<IJobContent, 'addToPractice'>;
  readonly #loaded = new Map<string, MaterialJob<Job>[]>();
  readonly #staged = new Map<string, MaterialJob<Job>[]>();

  constructor(content: Pick<IJobContent, 'addToPractice'>) {
    this.#content = content;
  }

  begin(kidId: string): void {
    this.#loaded.set(kidId, []);
    this.#staged.set(kidId, []);
  }

  async load(kidId: string, jobId: string): Promise<MaterialJob<Job> | null> {
    const job = await readJob(kidId, jobId);
    if (!job) return null;
    const entity = MaterialJob.restore(kidId, job);
    this.#loaded.get(kidId)?.push(entity);
    return entity;
  }

  async save(job: MaterialJob<Job>): Promise<void> {
    const staged = this.#staged.get(job.id);
    if (!staged) throw new Error('A job is saved only inside a command');
    if (!staged.includes(job)) staged.push(job);
  }

  add(job: MaterialJob<Job>): void {
    const staged = this.#staged.get(job.id);
    if (!staged) throw new Error('A job is added only inside a command');
    this.#loaded.get(job.id)?.push(job);
    staged.push(job);
  }

  nextId(): string {
    return newJobId();
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return (this.#loaded.get(kidId) ?? []).flatMap((j) => j.takeEvents());
  }

  // After the topics: an approved job's words and tasks first, the job last, so a job is approved on disk only
  // once its topic and its content are there. A failed save leaves it waiting, to be decided again.
  async commit(kidId: string): Promise<void> {
    for (const job of this.#staged.get(kidId) ?? []) {
      if (job.state.status === 'approved' && job.state.result) await this.#content.addToPractice(kidId, job.state);
      await saveJob(kidId, job.state);
    }
  }

  end(kidId: string): void {
    this.#loaded.delete(kidId);
    this.#staged.delete(kidId);
  }
}
