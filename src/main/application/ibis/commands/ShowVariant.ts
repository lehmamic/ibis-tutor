// ShowVariant.ts – Ibis' tool show_variant: a variant of an approved task on the screen (checked like a task from material).
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({
  kidId,
  token,
  args: toolArgs<{
    baseTaskId: string;
    question: unknown;
    choices?: string[];
    solutions: string[];
    hint: string;
    explain: string;
    level?: number;
  }>(),
});
type Input = z.output<typeof schema>;

// No UnitOfWork: it changes only the running practice, which saves itself to tutor/current.json for a crash
// (ADR 005); nothing else of the kid's data is written.
export const ShowVariantCommand = defineCommand<object>()('ShowVariant', schema, { unitOfWork: false });

export class ShowVariantCommandHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    return Promise.resolve(this.deps.ibis.practice(input.token, input.kidId).showVariant(input.args));
  }
}
