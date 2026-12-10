import type { IContentRepository } from '../../src/main/application/abstractions/IContentRepository.ts';
import type { IJobRepository } from '../../src/main/application/abstractions/IJobRepository.ts';
import type { IMaterialRepository } from '../../src/main/application/abstractions/IMaterialRepository.ts';
import type { ITopicUsage, TopicActivity } from '../../src/main/application/abstractions/ITopicUsage.ts';
import { ContentBook } from '../../src/main/domain/content/ContentBook.ts';
import type { ContentFiles, Task, Word } from '../../src/main/domain/content/types.ts';
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import type { Session, Subject } from '../../src/main/domain/kids/types.ts';
import { MaterialEntry, materialView } from '../../src/main/domain/material/MaterialEntry.ts';
import { MaterialJob } from '../../src/main/domain/material/MaterialJob.ts';
import type { Job, MaterialFile } from '../../src/main/domain/material/types.ts';
import { AggregateSessions } from '../../src/main/infrastructure/persistence/AggregateSessions.ts';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export class InMemoryJobRepository implements IJobRepository {
  readonly files = new Map<string, Job>();
  readonly #loaded = new Map<string, Map<string, MaterialJob<Job>>>();
  readonly #staged = new Map<string, MaterialJob<Job>[]>();
  #next = 100;

  begin(kidId: string): void {
    this.#loaded.set(kidId, new Map());
    this.#staged.set(kidId, []);
  }

  #known(kidId: string, file: Job): MaterialJob<Job> {
    const loaded = this.#loaded.get(kidId);
    const known = loaded?.get(file.id);
    if (known) return known;
    const job = MaterialJob.restore(kidId, copy(file));
    loaded?.set(file.id, job);
    return job;
  }

  async read(_kidId: string, jobId: string): Promise<Job | null> {
    const file = this.files.get(jobId);
    return file ? copy(file) : null;
  }

  async readAll(): Promise<Job[]> {
    return [...this.files.values()].map(copy);
  }

  async load(kidId: string, jobId: string): Promise<MaterialJob<Job> | null> {
    const file = this.files.get(jobId);
    return file ? this.#known(kidId, file) : null;
  }

  async loadAll(kidId: string): Promise<MaterialJob<Job>[]> {
    return [...this.files.values()].map((file) => this.#known(kidId, file));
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
    return `job-${++this.#next}`;
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#loaded.get(kidId)?.values() ?? [])].flatMap((j) => j.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    for (const job of this.#staged.get(kidId) ?? []) this.files.set(job.state.id, copy(job.state));
  }

  end(kidId: string): void {
    this.#loaded.delete(kidId);
    this.#staged.delete(kidId);
  }
}

export class InMemoryMaterialRepository implements IMaterialRepository {
  readonly files: MaterialFile[] = [];
  readonly #jobs: IJobRepository;
  readonly #open = new Map<string, Map<string, MaterialEntry>>();

  constructor(jobs: IJobRepository) {
    this.#jobs = jobs;
  }

  begin(kidId: string): void {
    this.#open.set(kidId, new Map());
  }

  async load(kidId: string, materialId: string): Promise<MaterialEntry | null> {
    const open = this.#open.get(kidId)!;
    const file = this.files.find((e) => e.id === materialId);
    if (!open.has(materialId) && file)
      open.set(materialId, MaterialEntry.restore(kidId, { ...file }, await this.#jobs.load(kidId, file.jobId)));
    return open.get(materialId) ?? null;
  }

  add(entry: MaterialEntry): void {
    this.#jobs.add(entry.job!);
    this.#open.get(entry.id)!.set(entry.file.id, entry);
  }

  async list(): Promise<MaterialFile[]> {
    return this.files.map((e) => ({ ...e }));
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#open.get(kidId)?.values() ?? [])].flatMap((e) => e.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    for (const entry of this.#open.get(kidId)?.values() ?? []) {
      const at = this.files.findIndex((e) => e.id === entry.file.id);
      if (entry.removed) {
        if (at >= 0) this.files.splice(at, 1);
      } else if (at < 0) this.files.push({ ...entry.file });
    }
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
  }
}

export class InMemoryContentRepository
  extends AggregateSessions<ContentFiles, ContentBook>
  implements IContentRepository
{
  words: Word[] = [];
  tasks: Task[] = [];
  commits = 0;
  protected readonly fileNames: readonly (keyof ContentFiles)[] = ['words', 'tasks'];

  protected async readFiles(): Promise<ContentFiles> {
    return { words: copy(this.words), tasks: copy(this.tasks) };
  }

  protected async writeFile<N extends keyof ContentFiles>(_kidId: string, name: N, content: ContentFiles[N]) {
    this.commits++;
    if (name === 'words') this.words = copy(content as Word[]);
    else this.tasks = copy(content as Task[]);
  }

  protected restore(kidId: string, files: ContentFiles): ContentBook {
    return ContentBook.restore(kidId, files);
  }
}

export class InMemoryTopicUsage implements ITopicUsage {
  sessions: Session[] = [];
  subjects: Subject[] = [];
  practising: string[] = [];
  readonly #jobs: () => Job[];
  readonly #material: () => MaterialFile[];

  constructor(jobs: () => Job[], material: () => MaterialFile[]) {
    this.#jobs = jobs;
    this.#material = material;
  }

  async usesTopic(
    _kidId: string,
    _topics: unknown[],
    _tasks: readonly unknown[],
    isHere: (id: string | undefined) => boolean,
    leavingJob?: string,
  ): Promise<boolean> {
    return (
      this.practising.some(isHere) ||
      this.#jobs().some(
        (j) => j.id !== leavingJob && isHere(j.topicId) && j.status !== 'rejected' && j.status !== 'failed',
      )
    );
  }

  async activity(): Promise<TopicActivity> {
    const jobs = this.#jobs();
    return {
      sessions: this.sessions,
      material: this.#material().map((e) =>
        materialView(
          e,
          jobs.find((j) => j.id === e.jobId),
        ),
      ),
      inbox: jobs,
      subjects: this.subjects,
    };
  }
}

export class InMemoryContent {
  readonly jobRepository = new InMemoryJobRepository();
  readonly materials = new InMemoryMaterialRepository(this.jobRepository);
  readonly repository = new InMemoryContentRepository();
  readonly usage = new InMemoryTopicUsage(
    () => this.jobs,
    () => this.entries,
  );

  get jobs(): Job[] {
    return [...this.jobRepository.files.values()];
  }

  get entries(): MaterialFile[] {
    return this.materials.files;
  }

  get tasks(): Task[] {
    return this.repository.tasks;
  }

  get words(): Word[] {
    return this.repository.words;
  }

  get sessions(): Session[] {
    return this.usage.sessions;
  }

  get subjects(): Subject[] {
    return this.usage.subjects;
  }

  get practising(): string[] {
    return this.usage.practising;
  }
}
