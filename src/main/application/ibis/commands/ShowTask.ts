// ShowTask.ts – Ibis' tool show_task: an approved task or a flashcard on the kid's screen (either taskId or wordId).
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ taskId?: string; wordId?: string }>() });
type Input = z.output<typeof schema>;

// No UnitOfWork: it changes only the running practice, which saves itself to tutor/current.json for a crash
// (ADR 005); nothing else of the kid's data is written.
export const ShowTaskCommand = defineCommand<object>()('ShowTask', schema, { unitOfWork: false });

export class ShowTaskCommandHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    if (!!input.args.taskId === !!input.args.wordId) return Promise.reject(new Error('Give either taskId or wordId.'));
    return this.deps.ibis.practice(input.token, input.kidId).showTask(input.args);
  }
}
