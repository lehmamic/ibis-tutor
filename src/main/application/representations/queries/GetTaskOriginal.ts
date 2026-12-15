import { z } from 'zod';

import { baseTaskId } from '../../../domain/content/variant.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { RepresentationDeps } from '../RepresentationDeps.ts';

const schema = z.object({ kidId, taskId: text(40) });
type Input = z.output<typeof schema>;

export const GetTaskOriginalQuery = defineQuery<string | null>()('GetTaskOriginal', schema);

type Deps = Pick<RepresentationDeps, 'content' | 'material'>;

// Why on demand: a crop is an image, too heavy to travel with every task view.
export class GetTaskOriginalQueryHandler implements RequestHandler<Input, string | null> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, taskId }: Input): Promise<string | null> {
    const task = (await this.deps.content.read(kidId)).task(baseTaskId(taskId));
    return task?.original ? this.deps.material.original(kidId, task.original) : null;
  }
}
