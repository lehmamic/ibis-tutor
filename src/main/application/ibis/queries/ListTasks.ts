import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { audibleTasks, listeningIn } from '../../methods/learningItems.ts';
import { kidId, token } from '../../schemas.ts';
import { scopeFor } from '../../topics/scopeFor.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { DEFAULT_TASKS, findSubject, listTasks, MAX_TASKS, SESSIONS_FOR_RECORD, type TaskList } from '../library.ts';

export const listTasksArgs = {
  subjectId: z.string(),
  stepId: z.string().optional(),
  goalId: z.string().optional(),
  topicId: z.string().optional(),
  topic: z.string().optional(),
  level: z.number().int().min(1).max(5).optional(),
  limit: z.number().int().min(1).max(MAX_TASKS).default(DEFAULT_TASKS),
};

const schema = z.object({ kidId, token: token.optional(), ...listTasksArgs });
type Input = z.output<typeof schema>;

export const ListTasksQuery = defineQuery<TaskList>()('ListTasks', schema);

export class ListTasksQueryHandler implements RequestHandler<Input, TaskList> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, stepId, goalId, topicId, ...filter }: Input): Promise<TaskList> {
    const scope = await scopeFor(this.deps, kidId, subjectId, { stepId, goalId, topicId });
    const [content, sessions, book] = await Promise.all([
      this.deps.record.read(kidId),
      this.deps.record.recentSessions(kidId, SESSIONS_FOR_RECORD),
      this.deps.topics.read(kidId),
    ]);
    const tasks = audibleTasks(content.tasks, listeningIn(content.subjects, scope));
    return listTasks({ ...content, tasks }, sessions, book.list(), findSubject(content, subjectId), filter, scope);
  }
}
