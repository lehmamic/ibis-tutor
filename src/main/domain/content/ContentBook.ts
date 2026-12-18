import { Entity } from '../Entity.ts';
import { sameLanguage } from '../languages/languageTag.ts';
import type { LanguageTag } from '../languages/types.ts';
import type { Job } from '../material/types.ts';
import { solutionLine } from '../representations/kidScene.ts';
import { RepresentationError } from '../representations/RepresentationError.ts';
import { resolveRepresentation } from '../representations/resolve.ts';
import type { ParamValues, Representation, RepresentationTemplate } from '../representations/types.ts';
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
  // Why a main language: a foreign word nobody tagged is in the language of its subject, unless its question already is.
  addFromJob(job: Readonly<Job>, newId: (prefix: 'w' | 't') => string, mainLanguage?: LanguageTag): void {
    const result = job.result;
    if (!result) return;
    const source = job.title;
    const origin = {
      jobId: job.id,
      ...(job.materialId ? { materialId: job.materialId } : {}),
      ...(job.topicId ? { topicId: job.topicId } : {}),
    };
    if (!this.#words.some(fromJob(job)))
      result.words.forEach((w) => {
        const answerLang = w.answerLang ?? (sameLanguage(w.questionLang, mainLanguage) ? undefined : mainLanguage);
        this.#words.push({
          id: newId('w'),
          subject: job.subjectId,
          question: w.question,
          answer: w.answer,
          ...(w.questionLang ? { questionLang: w.questionLang } : {}),
          ...(answerLang ? { answerLang } : {}),
          source,
          ...(job.topics?.[0] ? { topic: job.topics[0] } : {}),
          ...(w.file ? { file: w.file } : {}),
          ...origin,
        });
      });
    if (!this.#tasks.some(fromJob(job)))
      result.tasks.forEach((t) =>
        this.#tasks.push({ ...withTextOf(job.id, t), id: newId('t'), subject: job.subjectId, source, ...origin }),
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

  // Why only tasks whose values still resolve: a new version never breaks a task; the others keep their snapshot.
  upgradeTemplate(
    approved: { id: string; version: number; template: RepresentationTemplate },
    reported?: { taskId: string; values?: ParamValues },
  ): number {
    let upgraded = 0;
    for (const task of this.#tasks) {
      const own = task.id === reported?.taskId;
      if (!own && task.representation?.source?.id !== approved.id) continue;
      const values = (own ? reported?.values : undefined) ?? task.representation?.values;
      if (!values) continue;
      const representation: Representation = {
        template: approved.template,
        values,
        source: { id: approved.id, version: approved.version },
      };
      const solutions = solutionsAfter(task, representation);
      if (!solutions) continue;
      task.representation = representation;
      delete task.graphic;
      task.solutions = solutions;
      upgraded++;
    }
    return upgraded;
  }

  task(id: string): Readonly<Task> | undefined {
    return this.#tasks.find((t) => t.id === id);
  }

  usesTopic(isHere: (topicId: string | undefined) => boolean): boolean {
    return [...this.#words, ...this.#tasks].some((x) => isHere(x.topicId));
  }

  usesSubject(subjectId: string): boolean {
    return [...this.#words, ...this.#tasks].some((x) => x.subject === subjectId);
  }
}

// Why the job in the id: every job numbers its listening texts from the start.
function withTextOf<T extends Pick<Task, 'listen'>>(jobId: string, task: T): T {
  const { listen } = task;
  return listen?.textId ? { ...task, listen: { ...listen, textId: `${jobId}-${listen.textId}` } } : task;
}

function solutionsAfter(task: Task, representation: Representation): string[] | null {
  try {
    const scene = resolveRepresentation(representation);
    const answersInFigure = scene.fields.length > 0;
    if (answersInFigure !== (task.kind === 'representation')) return null;
    return answersInFigure ? [solutionLine(scene)] : task.solutions;
  } catch (e) {
    // Why silent: values that no longer fit the new version leave the task on its old snapshot.
    if (e instanceof RepresentationError) return null;
    throw e;
  }
}
