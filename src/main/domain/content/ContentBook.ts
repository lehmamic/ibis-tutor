import { Entity } from '../Entity.ts';
import type { Job } from '../material/types.ts';
import type { ContentFiles, ContentPlace, ContentRetag, Task, Word } from './types.ts';

type Origin = { jobId?: string; materialId?: string; topicId?: string; subject?: string };

const fromJob = (job: Readonly<Job>) => (x: Origin) => x.jobId === job.id;

export class ContentBook extends Entity {
  #words: Word[];
  #tasks: Task[];

  private constructor(kidId: string, files: ContentFiles) {
    super(kidId);
    this.#words = files.words.map((w) => ({ ...w }));
    this.#tasks = files.tasks.map((t) => ({ ...t }));
  }

  static restore(kidId: string, files: ContentFiles): ContentBook {
    return new ContentBook(kidId, files);
  }

  get words(): readonly Readonly<Word>[] {
    return this.#words;
  }

  get tasks(): readonly Readonly<Task>[] {
    return this.#tasks;
  }

  toFiles(): ContentFiles {
    return { words: this.#words.map((w) => ({ ...w })), tasks: this.#tasks.map((t) => ({ ...t })) };
  }

  // Why each file is checked on its own (by jobId, never by title): after a half saved approval (the app stopped in
  // between, the job still waits) a second approval adds only what is missing.
  addFromJob(job: Readonly<Job>, newId: (prefix: 'w' | 't') => string): void {
    const result = job.result;
    if (!result) return;
    const source = job.title;
    const origin = {
      jobId: job.id,
      ...(job.materialId ? { materialId: job.materialId } : {}),
      ...(job.topicId ? { topicId: job.topicId } : {}),
    };
    if (!this.#words.some(fromJob(job)))
      result.words.forEach((w) =>
        this.#words.push({
          id: newId('w'),
          subject: job.subjectId,
          question: w.question,
          answer: w.answer,
          source,
          ...(job.topics?.[0] ? { topic: job.topics[0] } : {}),
          ...(w.file ? { file: w.file } : {}),
          ...origin,
        }),
      );
    if (!this.#tasks.some(fromJob(job)))
      result.tasks.forEach((t) =>
        this.#tasks.push({ ...t, id: newId('t'), subject: job.subjectId, source, ...origin }),
      );
  }

  holdsJob(job: Readonly<Job>): boolean {
    const result = job.result;
    if (!result || (!result.words.length && !result.tasks.length)) return false;
    return (
      (!result.words.length || this.#words.some(fromJob(job))) &&
      (!result.tasks.length || this.#tasks.some(fromJob(job)))
    );
  }

  moveMaterial(materialId: string, to: ContentPlace, tag?: string): void {
    for (const x of [...this.#words, ...this.#tasks]) {
      if (x.materialId !== materialId) continue;
      x.subject = to.subjectId;
      if (to.topicId) x.topicId = to.topicId;
      else delete x.topicId;
    }
    if (tag) for (const w of this.#words) if (w.materialId === materialId) w.topic = tag;
  }

  removeMaterial(materialId: string): void {
    this.#words = this.#words.filter((w) => w.materialId !== materialId);
    this.#tasks = this.#tasks.filter((t) => t.materialId !== materialId);
  }

  retag(which: ContentRetag, topicId: string): void {
    const made = (x: Origin) =>
      (!!x.topicId && !!which.topics?.includes(x.topicId)) || (!!which.material && x.materialId === which.material);
    for (const x of [...this.#words, ...this.#tasks]) if (made(x)) x.topicId = topicId;
  }

  usesTopic(isHere: (topicId: string | undefined) => boolean): boolean {
    return [...this.#words, ...this.#tasks].some((x) => isHere(x.topicId));
  }

  usesSubject(subjectId: string): boolean {
    return [...this.#words, ...this.#tasks].some((x) => x.subject === subjectId);
  }
}
