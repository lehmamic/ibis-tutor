import fs from 'node:fs/promises';
import path from 'node:path';

import type { IJobRepository } from '../../application/abstractions/IJobRepository.ts';
import { isAgentId } from '../../domain/agents/agents.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { KidError } from '../../domain/KidError.ts';
import { PROFILE_GONE } from '../../domain/kids/messages.ts';
import { withKnownSubject } from '../../domain/material/jobSubject.ts';
import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import { JOB_NOT_FOUND } from '../../domain/material/messages.ts';
import type { Job, JobAgent } from '../../domain/material/types.ts';
import { validLessonBlocks } from '../persistence/normalize.ts';
import { kidFolder, readJson, writeFileAtomic } from '../persistence/storage.ts';

const jobFile = (kidId: string, jobId: string) => path.join(kidFolder(kidId), 'inbox', jobId + '.json');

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

const newestFirst = (a: Job, b: Job) => b.created.localeCompare(a.created);

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => !!value && typeof value === 'object' && !Array.isArray(value);
const listOf = (value: unknown, item: (entry: Fields) => boolean) =>
  Array.isArray(value) && value.every((entry) => isFields(entry) && item(entry));
const isStepTime = (s: Fields) => typeof s.step === 'string' && typeof s.ms === 'number';
const isFileProgress = (f: Fields) => typeof f.file === 'string' && typeof f.state === 'string';

const isRun = (run: unknown) =>
  isFields(run) &&
  typeof run.startedAt === 'string' &&
  typeof run.step === 'string' &&
  typeof run.stepStartedAt === 'string' &&
  typeof run.pages === 'number' &&
  listOf(run.files, isFileProgress) &&
  listOf(run.steps, isStepTime);

const isTiming = (timing: unknown) =>
  isFields(timing) &&
  typeof timing.kind === 'string' &&
  typeof timing.pages === 'number' &&
  typeof timing.totalMs === 'number' &&
  typeof timing.finishedAt === 'string' &&
  listOf(timing.steps, isStepTime);

const isFind = (find: unknown) =>
  isFields(find) &&
  (['url', 'title', 'sender', 'reason', 'useFor', 'summary'] as const).every((k) => typeof find[k] === 'string') &&
  Array.isArray(find.quotes) &&
  find.quotes.every((q) => typeof q === 'string') &&
  typeof find.kidMayOpen === 'boolean';

const isSearch = (search: unknown) =>
  isFields(search) && typeof search.gap === 'string' && (search.url === undefined || typeof search.url === 'string');

const isLessonRequest = (request: unknown) =>
  isFields(request) &&
  typeof request.objective === 'string' &&
  typeof request.reason === 'string' &&
  (request.focus === undefined || typeof request.focus === 'string');

const isLessonDraft = (draft: unknown) =>
  isFields(draft) &&
  typeof draft.title === 'string' &&
  typeof draft.objective === 'string' &&
  Array.isArray(draft.missing) &&
  validLessonBlocks(draft.blocks) &&
  isFields(draft.mainSource) &&
  typeof draft.mainSource.materialId === 'string' &&
  typeof draft.mainSource.label === 'string';

function normalizeLesson(j: Job): void {
  if (j.lesson === undefined) return;
  if (!isFields(j.lesson) || !isLessonRequest(j.lesson.request)) return void delete j.lesson;
  if (j.lesson.draft !== undefined && !isLessonDraft(j.lesson.draft)) delete j.lesson.draft;
}

const isReferenceDraft = (draft: unknown) =>
  isFields(draft) &&
  typeof draft.title === 'string' &&
  Array.isArray(draft.missing) &&
  validLessonBlocks(draft.blocks) &&
  isFields(draft.mainSource) &&
  typeof draft.mainSource.materialId === 'string' &&
  typeof draft.mainSource.label === 'string';

const isReferenceRequest = (request: unknown) =>
  isFields(request) &&
  typeof request.reason === 'string' &&
  (request.focus === undefined || typeof request.focus === 'string');

function normalizeReference(j: Job): void {
  if (j.reference === undefined) return;
  if (!isFields(j.reference) || !isReferenceRequest(j.reference.request)) return void delete j.reference;
  const lessonIds: unknown = j.reference.lessonIds;
  j.reference.lessonIds = Array.isArray(lessonIds) ? lessonIds.filter((id) => typeof id === 'string') : [];
  if (j.reference.draft !== undefined && !isReferenceDraft(j.reference.draft)) delete j.reference.draft;
  if (j.reference.restart !== undefined && j.reference.restart !== true) delete j.reference.restart;
}

// Why dropped: a name this version does not know must not reach the card of the job.
function dropUnknownAgents(record: JobAgent | undefined): void {
  if (!record) return;
  for (const key of ['agent', 'insteadOf'] as const) if (!isAgentId(record[key])) delete record[key];
}

// Why drop instead of fail: a broken run, timing, find, search, lesson or sheet only loses that part, never the job.
function normalizeJob(job: unknown): Job | null {
  const j = job as Job | null;
  if (!j || typeof j !== 'object' || typeof j.id !== 'string' || typeof j.created !== 'string') return null;
  j.subjectId = typeof j.subjectId === 'string' ? j.subjectId : '';
  j.subject = typeof j.subject === 'string' ? j.subject : '';
  if (j.run !== undefined && !isRun(j.run)) delete j.run;
  if (j.timing !== undefined && !isTiming(j.timing)) delete j.timing;
  dropUnknownAgents(j.run);
  dropUnknownAgents(j.timing);
  if (j.find !== undefined && !isFind(j.find)) delete j.find;
  if (j.search !== undefined && !isSearch(j.search)) delete j.search;
  normalizeLesson(j);
  normalizeReference(j);
  return j;
}

export async function readJob(kidId: string, jobId: string): Promise<Job | null> {
  if (!/^job-\d+$/.test(jobId)) throw new KidError(JOB_NOT_FOUND);
  return normalizeJob(await readJson<unknown>(jobFile(kidId, jobId), null));
}

export async function inbox(kidId: string): Promise<Job[]> {
  const folder = path.join(kidFolder(kidId), 'inbox');
  let names: string[];
  try {
    names = (await fs.readdir(folder)).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  const list = await Promise.all(
    names.map(async (n) => normalizeJob(await readJson<unknown>(path.join(folder, n), null))),
  );
  return list.filter((j): j is Job => j !== null).sort(newestFirst);
}

type KnownSubjects = { has(subjectId: string): boolean };
type SubjectViews = {
  read(kidId: string): Promise<KnownSubjects>;
  current(kidId: string): Promise<KnownSubjects>;
};

export class JsonJobRepository implements IJobRepository {
  readonly #loaded = new Map<string, Map<string, MaterialJob<Job>>>();
  readonly #staged = new Map<string, MaterialJob<Job>[]>();
  readonly #subjects: SubjectViews;

  constructor(subjects: SubjectViews) {
    this.#subjects = subjects;
  }

  // Why two views: only the command that owns open subject changes may see them; queries read the saved subjects.
  async #withSubjects(view: keyof SubjectViews, kidId: string, jobs: Job[]): Promise<Job[]> {
    if (!jobs.length) return jobs;
    const known = await this.#subjects[view](kidId);
    return jobs.map((job) => withKnownSubject(job, (id) => known.has(id)));
  }

  async #readOne(view: keyof SubjectViews, kidId: string, jobId: string): Promise<Job | null> {
    const job = await readJob(kidId, jobId);
    return job && (await this.#withSubjects(view, kidId, [job]))[0];
  }

  begin(kidId: string): void {
    this.#loaded.set(kidId, new Map());
    this.#staged.set(kidId, []);
  }

  // Why one entity per job and command: a command that loads a job twice (an auto-approval) must change one object.
  #known(kidId: string, job: Job): MaterialJob<Job> {
    const loaded = this.#loaded.get(kidId);
    const known = loaded?.get(job.id);
    if (known) return known;
    const entity = MaterialJob.restore(kidId, job);
    loaded?.set(job.id, entity);
    return entity;
  }

  read(kidId: string, jobId: string): Promise<Job | null> {
    return this.#readOne('read', kidId, jobId);
  }

  async readAll(kidId: string): Promise<Job[]> {
    return this.#withSubjects('read', kidId, await inbox(kidId));
  }

  async load(kidId: string, jobId: string): Promise<MaterialJob<Job> | null> {
    const known = this.#loaded.get(kidId)?.get(jobId);
    if (known) return known;
    const job = await this.#readOne('current', kidId, jobId);
    return job && this.#known(kidId, job);
  }

  // Why the loaded ones too: a job added in this command is not on disk yet, but its rules must already count it.
  async loadAll(kidId: string): Promise<MaterialJob<Job>[]> {
    const jobs = await this.#withSubjects('current', kidId, await inbox(kidId));
    const onDisk = jobs.map((job) => this.#known(kidId, job));
    const added = [...(this.#loaded.get(kidId)?.values() ?? [])].filter((job) => !onDisk.includes(job));
    return [...onDisk, ...added].sort((a, b) => newestFirst(a.state, b.state));
  }

  async save(job: MaterialJob<Job>): Promise<void> {
    const staged = this.#staged.get(job.id);
    if (!staged) throw new Error('A job is saved only inside a command');
    if (!staged.includes(job)) staged.push(job);
  }

  add(job: MaterialJob<Job>): void {
    const staged = this.#staged.get(job.id);
    if (!staged) throw new Error('A job is added only inside a command');
    this.#loaded.get(job.id)?.set(job.state.id, job);
    staged.push(job);
  }

  nextId(): string {
    return newJobId();
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#loaded.get(kidId)?.values() ?? [])].flatMap((j) => j.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    for (const job of this.#staged.get(kidId) ?? []) await saveJob(kidId, job.state);
  }

  end(kidId: string): void {
    this.#loaded.delete(kidId);
    this.#staged.delete(kidId);
  }
}
