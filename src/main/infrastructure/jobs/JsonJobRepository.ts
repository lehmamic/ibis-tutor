import fs from 'node:fs/promises';
import path from 'node:path';

import type { IJobContent } from '../../application/abstractions/IJobContent.ts';
import type { IJobRepository } from '../../application/abstractions/IJobRepository.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { KidError } from '../../domain/KidError.ts';
import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import { kidFolder, readJson, readKidFile, writeFileAtomic } from '../persistence/storage.ts';

const jobFile = (kidId: string, jobId: string) => path.join(kidFolder(kidId), 'inbox', jobId + '.json');

export const PROFILE_GONE = 'Das Profil wurde gelöscht.';

// Why only the inbox folder is made: a profile deleted while Claude works must stay deleted, so a job saved after
// that fails instead of bringing the kid's folder back.
export async function saveJob(kidId: string, job: Job): Promise<void> {
  try {
    await writeFileAtomic(jobFile(kidId, job.id), JSON.stringify(job, null, 2), 'only-last');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new KidError(PROFILE_GONE);
    throw e;
  }
}

// Why lastId: two jobs started in the same millisecond must not get the same id.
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

  // Why one entity per job and command: a command that loads a job twice (an auto-approval) must change one object.
  async load(kidId: string, jobId: string): Promise<MaterialJob<Job> | null> {
    const known = this.#loaded.get(kidId)?.find((j) => j.state.id === jobId);
    if (known) return known;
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

  // Why this order (after the topics, content first, the job last): a job is approved on disk only once its topic
  // and its content are there; a failed save leaves it waiting, to be decided again.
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
