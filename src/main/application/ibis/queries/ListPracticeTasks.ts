import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { DEFAULT_TASKS, listTasks, MAX_TASKS, type TaskList } from '../library.ts';
import { practiceSubject, runningPractice } from '../runningPractice.ts';

export const SESSIONS_FOR_RECORD = 30;

export const listPracticeTasksArgs = {
  topic: z.string().optional(),
  level: z.number().int().min(1).max(5).optional(),
  limit: z.number().int().min(1).max(MAX_TASKS).default(DEFAULT_TASKS),
};

const schema = z.object({ kidId, token, args: z.object(listPracticeTasksArgs) });
type Input = z.output<typeof schema>;

export const ListPracticeTasksQuery = defineQuery<TaskList>()('ListPracticeTasks', schema);

export class ListPracticeTasksQueryHandler implements RequestHandler<Input, TaskList> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<TaskList> {
    const { practice } = await runningPractice(this.deps, token, kidId);
    const subject = await practiceSubject(this.deps, kidId, practice);
    const [content, sessions, book] = await Promise.all([
      this.deps.record.read(kidId),
      this.deps.record.recentSessions(kidId, SESSIONS_FOR_RECORD),
      this.deps.topics.read(kidId),
    ]);
    const list = listTasks(content, sessions, book.list(), subject, args, practice.scope);
    // Why in a query: the listed ids only widen what show_task accepts; the running practice keeps them in memory and
    // its next change saves them along.
    practice.markListed(list.tasks.map((t) => t.id));
    return list;
  }
}
