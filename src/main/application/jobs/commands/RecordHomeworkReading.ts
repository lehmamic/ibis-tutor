import { z } from 'zod';

import { cleanHomework, homeworkTitle } from '../../../domain/material/cleanHomework.ts';
import { isHomework } from '../../../domain/material/homework.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';
import { readingOf, recognise } from '../recognise.ts';

const schema = z.object({ kidId, jobId: JOB_ID, answer: z.record(z.string(), z.unknown()) });
type Input = z.output<typeof schema>;

export const RecordHomeworkReadingCommand = defineCommand<boolean>()('RecordHomeworkReading', schema, {
  contentLock: () => true,
});

type Deps = Pick<JobDeps, 'jobs' | 'subjects' | 'goals' | 'topics' | 'clock'>;

export class RecordHomeworkReadingCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId, answer }: Input): Promise<boolean> {
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.isRunning || !isHomework(job.state)) return false;
    const [subjects, goals, topics] = await Promise.all([
      this.deps.subjects.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.topics.read(kidId),
    ]);
    const reading = cleanHomework(answer, job.state.run?.files.map((f) => f.file) ?? []);
    const place = recognise(job.state, readingOf(answer), { subjects, goals, topics });
    job.homeworkRead({ title: homeworkTitle(answer.title), reading, place }, this.deps.clock.now());
    job.followTopic(topics.canonical(job.state.topicId));
    await this.deps.jobs.save(job);
    return true;
  }
}
