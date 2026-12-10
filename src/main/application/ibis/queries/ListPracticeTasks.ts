// ListPracticeTasks.ts – Ibis' tool list_tasks in a practice: the approved tasks of its subject and scope.
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ topic?: string; level?: number; limit?: number }>() });
type Input = z.output<typeof schema>;

export const ListPracticeTasksQuery = defineQuery<object>()('ListPracticeTasks', schema);

export class ListPracticeTasksQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    return Promise.resolve(this.deps.ibis.practice(input.token, input.kidId).listTasks(input.args));
  }
}
