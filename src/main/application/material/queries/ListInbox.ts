import { z } from 'zod';

import { missingLanguages } from '../../../domain/languages/cleanLanguageProfile.ts';
import { jobForViewer } from '../../../domain/material/findView.ts';
import { isHomework, usableReading } from '../../../domain/material/homework.ts';
import { jobActions } from '../../../domain/material/jobActions.ts';
import { batchFiles, progressView, uncheckedTasks } from '../../../domain/material/jobView.ts';
import { newSubjectName } from '../../../domain/material/newSubjectName.ts';
import { resultBlocks } from '../../../domain/material/resultBlocks.ts';
import type { InboxJob, Job, JobTiming } from '../../../domain/material/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { templateViews } from '../templateViews.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListInboxQuery = defineQuery<InboxJob[]>()('ListInbox', schema);

export class ListInboxQueryHandler implements RequestHandler<Input, InboxJob[]> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<InboxJob[]> {
    const adults = this.deps.mode.isAdults();
    const viewer = { parents: this.deps.actor.parentsPresent() };
    const jobs = await this.deps.jobs.readAll(input.kidId);
    const timings = jobs.flatMap((job) => (job.timing ? [job.timing] : []));
    const filesOf = new Map((await this.deps.materials.list(input.kidId)).map((m) => [m.jobId, m.files]));
    const library = await this.deps.library.read();
    const templates = new Map<string, InboxJob['templates']>();
    for (const job of jobs)
      if (job.status === 'waiting' && job.result?.templates?.length)
        templates.set(job.id, await templateViews(this.deps.library, library, job));
    const subjects = await this.deps.subjects.read(input.kidId);
    return jobs.map((job) => {
      const newLanguages = missingLanguages(job.result?.languages ?? [], subjects.byId(job.subjectId)?.languages);
      const unchecked = uncheckedTasks(job);
      const files = filesOf.get(job.id) ?? [];
      return {
        ...jobForViewer(job, viewer),
        ...(job.result ? { result: { ...job.result, stumblingBlocks: resultBlocks(job.result) } } : {}),
        ...(job.homework ? { homework: { ...job.homework, reading: usableReading(job) } } : {}),
        newSubject: newSubjectName(job),
        actions: jobActions(job, adults),
        ...this.#progress(job, timings),
        ...((job.kind === 'material' || isHomework(job)) && files.length
          ? { files: batchFiles(job, files.map(baseName)) }
          : {}),
        ...(unchecked.length ? { unchecked } : {}),
        ...(job.status === 'waiting' && newLanguages.length ? { newLanguages } : {}),
        ...(templates.get(job.id)?.length ? { templates: templates.get(job.id) } : {}),
      };
    });
  }

  #progress(job: Job, timings: JobTiming[]): Pick<InboxJob, 'progress'> {
    if (job.status !== 'running' || !job.run) return {};
    return { progress: progressView(job.kind ?? 'material', job.run, timings) };
  }
}

const baseName = (file: string) => file.replace(/^.*[\\/]/, '');
