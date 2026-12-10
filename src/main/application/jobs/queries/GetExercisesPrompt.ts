import { z } from 'zod';

import type { QuestionPart } from '../../../domain/content/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { DEFAULT_AGE } from '../../../domain/kids/KidProfile.ts';
import { topicBlocks } from '../../../domain/progress/stumblingBlocks.ts';
import { sameTopic } from '../../../domain/topics/scope.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { JOB_ID } from '../commands/ApproveJob.ts';
import type { JobDeps } from '../JobDeps.ts';

export const PROMPT_WORDS = 60;
export const PROMPT_TASKS = 20;
export const BLOCK_SESSIONS = 30;
export const TOPIC_BLOCKS = 6;

export type ExercisesPrompt = {
  age: number;
  subject: string;
  topic?: string;
  stumblingBlocks: string[];
  words: [string, string][];
  earlierTasks: QuestionPart[][];
};

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const GetExercisesPromptQuery = defineQuery<ExercisesPrompt>()('GetExercisesPrompt', schema);

type Deps = Pick<JobDeps, 'jobs' | 'subjects' | 'topics' | 'content' | 'profiles' | 'sessions'>;

export class GetExercisesPromptQueryHandler implements RequestHandler<Input, ExercisesPrompt> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<ExercisesPrompt> {
    const job = await this.deps.jobs.read(kidId, jobId);
    if (!job) throw new KidError('Diesen Auftrag gibt es nicht.');
    const subject = (await this.deps.subjects.read(kidId)).byId(job.subjectId);
    if (!subject) throw new KidError('Das Fach gibt es nicht mehr.');
    const all = (await this.deps.topics.read(kidId)).list();
    const topic = canonical(all, job.topicId);
    if (job.topicId && !topic) throw new KidError('Das Thema gibt es nicht mehr.');
    const [content, profile] = await Promise.all([this.deps.content.read(kidId), this.deps.profiles.read(kidId)]);
    const inTopic = (id?: string) => !!topic && sameTopic(all, id, topic.id);
    const fits = (x: { subject: string; topicId?: string }) =>
      x.subject === subject.id && (!topic || inTopic(x.topicId));
    const topicItems = new Set([...content.tasks, ...content.words].filter((x) => inTopic(x.topicId)).map((x) => x.id));
    const blocks = topic
      ? topicBlocks({
          sessions: await this.deps.sessions.recent(kidId, BLOCK_SESSIONS),
          jobs: await this.deps.jobs.readAll(kidId),
          fitsJob: (j) => inTopic(j.topicId),
          countsItem: (id) => topicItems.has(id),
          subjectBlocks: subject.stumblingBlocks,
          limit: TOPIC_BLOCKS,
        })
      : subject.stumblingBlocks;
    return {
      age: profile.state.age || DEFAULT_AGE,
      subject: subject.name,
      ...(topic ? { topic: topic.name } : {}),
      stumblingBlocks: blocks,
      words: content.words
        .filter(fits)
        .slice(0, PROMPT_WORDS)
        .map((w) => [w.question, w.answer]),
      earlierTasks: content.tasks
        .filter(fits)
        .slice(0, PROMPT_TASKS)
        .map((t) => t.question),
    };
  }
}
