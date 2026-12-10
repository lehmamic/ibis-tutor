import { z } from 'zod';

import type { TaskFilter } from '../../abstractions/IContentLibrary.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, toolArgs } from '../../schemas.ts';
import { scopeFor } from '../../topics/scopeFor.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({
  kidId,
  subjectId: z.string(),
  filter: toolArgs<TaskFilter>(),
  stepId: z.string().optional(),
  topicId: z.string().optional(),
});
type Input = z.output<typeof schema>;

export const ListTasksQuery = defineQuery<object>()('ListTasks', schema);

export class ListTasksQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<object> {
    const topicIds = await scopeFor(this.deps, input.kidId, input.subjectId, input);
    return this.deps.library.listTasks(input.kidId, input.subjectId, input.filter, topicIds);
  }
}
