import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { cleanResult, MAX_MATERIAL_PAGES } from '../../../domain/material/cleanResult.ts';
import { homeworkQuestions, openHomework, repeatsHomework } from '../../../domain/material/homework.ts';
import type { MaterialJob } from '../../../domain/material/MaterialJob.ts';
import type { Job, MaterialResult } from '../../../domain/material/types.ts';
import { linkTemplates, originalRequests } from '../../../domain/representations/linkTemplates.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { homeworkSince } from '../../methods/homeworkNow.ts';
import { kidId } from '../../schemas.ts';
import { autoApproves } from '../autoApproval.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';
import { agentText, readingOf, recognise } from '../recognise.ts';
import { revisedResult } from '../revision.ts';

const schema = z.object({
  kidId,
  jobId: JOB_ID,
  answer: z.record(z.string(), z.unknown()),
  pages: z.number().int().min(1).max(MAX_MATERIAL_PAGES),
});
const TITLE = agentText(120);

export const MATH_NOT_CHECKED = 'Claude hat die Mathe-Aufgaben nicht geprüft. Versuch es nochmals.';

export const ONLY_HOMEWORK = 'Die Übungen waren gleich wie die Hausaufgabe. Versuch es nochmals.';

type Input = z.output<typeof schema>;

export const RecordJobResultCommand = defineCommand<boolean>()('RecordJobResult', schema, { contentLock: () => true });

export class RecordJobResultCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: JobDeps;

  constructor(deps: JobDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId, answer, pages }: Input): Promise<boolean> {
    const { jobs, mode } = this.deps;
    const job = await jobs.load(kidId, jobId);
    if (!job?.isRunning) return false;
    const auto = autoApproves(mode, kidId, job.kind, this.deps.settings);
    const announce = auto ? null : { adults: mode.isAdults() };
    if (job.kind === 'representation') {
      const result = await revisedResult(this.deps, kidId, job.state, answer);
      job.read({ result }, announce, this.deps.clock.now());
      await jobs.save(job);
      return true;
    }
    const topics = await this.deps.topics.read(kidId);
    const material = job.kind === 'material';
    const place = material
      ? recognise(job.state, readingOf(answer), {
          subjects: await this.deps.subjects.read(kidId),
          goals: await this.deps.goals.read(kidId),
          topics,
        })
      : undefined;
    const title = material ? TITLE.parse(answer.title) : undefined;
    const files = job.state.run?.files.map((f) => f.file) ?? [];
    const { subjectId, subject, suggestedSubject } = place ?? job.state;
    const linked = await this.#linked(kidId, job, answer, files);
    const result = cleanResult(linked.answer, pages, files, { id: subjectId, name: subject || suggestedSubject });
    if (result.refused && !result.tasks.length && !result.words.length) throw new KidError(MATH_NOT_CHECKED);
    if (job.kind === 'exercises') await this.#withoutHomework(kidId, job.state, result);
    job.read(
      { title, result: await this.#withTemplates(kidId, job, result, linked.crops), place },
      announce,
      this.deps.clock.now(),
    );
    job.followTopic(topics.canonical(job.state.topicId));
    await jobs.save(job);
    return true;
  }

  // Why dropped and not withheld: the app asked for new exercises, so a copy of the homework is simply a bad one.
  async #withoutHomework(kidId: string, job: Readonly<Job>, result: MaterialResult): Promise<void> {
    const jobs = await this.deps.jobs.readAll(kidId);
    const homework = [
      ...openHomework(jobs, homeworkSince(this.deps.clock.today())),
      ...homeworkQuestions(jobs.find((j) => j.id === job.homeworkJobId)),
    ];
    const other = result.tasks.filter((t) => !repeatsHomework(t.question, homework));
    const repeated = result.tasks.length - other.length;
    if (!repeated) return;
    if (!other.length && !result.words.length) throw new KidError(ONLY_HOMEWORK);
    result.tasks = other;
    result.repeated = repeated;
  }

  async #linked(kidId: string, job: MaterialJob<Job>, answer: Record<string, unknown>, files: string[]) {
    const tasks: unknown[] = Array.isArray(answer.tasks)
      ? answer.tasks.map((t) => (t && typeof t === 'object' ? { ...t } : t))
      : [];
    const crops = new Map<string, Uint8Array>();
    for (const request of originalRequests(tasks, files, job.state.id)) {
      const bytes = await this.deps.images.crop(kidId, request.file, request.box);
      if (bytes) crops.set(request.name, bytes);
    }
    const library = await this.deps.library.load(kidId);
    // Why: a job read again leaves no pending version of its first reading.
    library.decide(job.state.id, false);
    linkTemplates(tasks, library, {
      origin: { kidId, jobId: job.state.id, ...(job.state.materialId ? { materialId: job.state.materialId } : {}) },
      created: this.deps.clock.now(),
      newId: () => this.deps.ids.newId('rt'),
      crops,
    });
    return { answer: { ...answer, tasks }, crops };
  }

  async #withTemplates(
    kidId: string,
    job: MaterialJob<Job>,
    result: MaterialResult,
    crops: ReadonlyMap<string, Uint8Array>,
  ): Promise<MaterialResult> {
    for (const task of result.tasks) {
      const bytes = task.original ? crops.get(task.original) : undefined;
      if (task.original && bytes) this.deps.material.addOriginal(kidId, task.original, bytes);
    }
    const library = await this.deps.library.load(kidId);
    library.keepPending(
      job.state.id,
      result.tasks.flatMap((t) => (t.representation?.source ? [t.representation.source] : [])),
    );
    const templates = library.pendingOf(job.state.id);
    return templates.length ? { ...result, templates } : result;
  }
}
