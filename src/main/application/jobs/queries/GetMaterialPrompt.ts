import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import type { Job } from '../../../domain/material/types.ts';
import { liveScope, liveTopics } from '../../../domain/topics/scope.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { JOB_ID } from '../commands/ApproveJob.ts';
import type { JobDeps } from '../JobDeps.ts';

export const FILE_GONE = 'Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch.';

export type MaterialPrompt = {
  context: {
    subjects: { id: string; name: string }[];
    topics: { id: string; subject: string; name: string; done?: true }[];
    goals: {
      id: string;
      title: string;
      subject: string;
      date?: string;
      topicIds?: string[];
      limit?: string;
      aim?: string;
    }[];
  };
  files: string[];
};

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const GetMaterialPromptQuery = defineQuery<MaterialPrompt>()('GetMaterialPrompt', schema);

type Deps = Pick<JobDeps, 'jobs' | 'subjects' | 'topics' | 'goals' | 'materials'>;

export class GetMaterialPromptQueryHandler implements RequestHandler<Input, MaterialPrompt> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<MaterialPrompt> {
    const job = await this.deps.jobs.read(kidId, jobId);
    if (!job) throw new KidError('Diesen Auftrag gibt es nicht.');
    const [subjects, book, goalBook] = await Promise.all([
      this.deps.subjects.read(kidId),
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
    ]);
    const all = book.list();
    const goals = goalBook.goals.map((g) => g.state).filter((g) => g.status === 'active');
    return {
      context: {
        subjects: subjects.list().map((s) => ({ id: s.id, name: s.name })),
        // Why: merged topics are only pointers, Claude must never see them.
        topics: liveTopics(all).map((t) => ({
          id: t.id,
          subject: t.subject,
          name: t.name,
          ...(t.status === 'done' ? { done: true as const } : {}),
        })),
        goals: goals.map((g) => {
          // Why `all`, not the live topics: a merged id must lead on to the topic it went into.
          const topicIds = liveScope(all, g.scope.topicIds);
          return {
            id: g.id,
            title: g.title,
            subject: g.subject,
            date: g.targetDate,
            ...(topicIds.length ? { topicIds } : {}),
            ...(g.scope.limit ? { limit: g.scope.limit.text } : {}),
            ...(g.aim ? { aim: g.aim } : {}),
          };
        }),
      },
      files: job.text ? [] : await this.#files(kidId, job),
    };
  }

  async #files(kidId: string, job: Job): Promise<string[]> {
    const entry = job.materialId
      ? (await this.deps.materials.list(kidId)).find((e) => e.id === job.materialId)
      : undefined;
    const files = entry?.files.length ? entry.files : job.file ? [job.file] : [];
    if (!files.length) throw new KidError(FILE_GONE);
    return files;
  }
}
