import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { cleanResult, MAX_MATERIAL_PAGES } from '../../../domain/material/cleanResult.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { autoApproves } from '../autoApproval.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';
import { claudeText, readingOf, recognise } from '../recognise.ts';

const schema = z.object({
  kidId,
  jobId: JOB_ID,
  answer: z.record(z.string(), z.unknown()),
  pages: z.number().int().min(1).max(MAX_MATERIAL_PAGES),
});
const TITLE = claudeText(120);

export const MATH_NOT_CHECKED = 'Claude hat die Mathe-Aufgaben nicht geprüft. Versuch es nochmals.';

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
    const topics = await this.deps.topics.read(kidId);
    const material = job.kind === 'material';
    const place = material
      ? recognise(job.state, readingOf(answer), {
          subjects: await this.deps.subjects.read(kidId),
          goals: await this.deps.goals.read(kidId),
          topics,
        })
      : undefined;
    const auto = autoApproves(mode, kidId, job.kind);
    const title = material ? TITLE.parse(answer.title) : undefined;
    const files = job.state.run?.files.map((f) => f.file) ?? [];
    const { subjectId, subject, suggestedSubject } = place ?? job.state;
    const result = cleanResult(answer, pages, files, { id: subjectId, name: subject || suggestedSubject });
    if (result.refused && !result.tasks.length && !result.words.length) throw new KidError(MATH_NOT_CHECKED);
    job.read({ title, result, place }, auto ? null : { adults: mode.isAdults() }, this.deps.clock.now());
    job.followTopic(topics.canonical(job.state.topicId));
    await jobs.save(job);
    return true;
  }
}
