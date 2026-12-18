import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { audibleTasks, listeningIn } from '../../methods/learningItems.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { DEFAULT_TASKS, listTasks, MAX_TASKS, SESSIONS_FOR_RECORD, type TaskList } from '../library.ts';
import { practiceSubject, runningPractice } from '../runningPractice.ts';

export const listPracticeTasksArgs = {
  topic: z.string().optional(),
  level: z.number().int().min(1).max(5).optional(),
  limit: z.number().int().min(1).max(MAX_TASKS).default(DEFAULT_TASKS),
};

const schema = z.object({ kidId, token, args: z.object(listPracticeTasksArgs) });
type Input = z.output<typeof schema>;

export const ListPracticeTasksCommand = defineCommand<TaskList>()('ListPracticeTasks', schema);

export class ListPracticeTasksCommandHandler implements RequestHandler<Input, TaskList> {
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
    const tasks = audibleTasks(content.tasks, listeningIn(content.subjects, practice.scope));
    const list = listTasks({ ...content, tasks }, sessions, book.list(), subject, args, practice.scope);
    practice.markListed(list.tasks.map((t) => t.id));
    return list;
  }
}
