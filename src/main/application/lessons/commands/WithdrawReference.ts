import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';

const schema = z.object({ kidId, referenceId: requiredText(40) });
type Input = z.output<typeof schema>;

export const WithdrawReferenceCommand = defineCommand<boolean>()('WithdrawReference', schema, { access: 'parents' });

export class WithdrawReferenceCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: Pick<LessonDeps, 'references'>;

  constructor(deps: Pick<LessonDeps, 'references'>) {
    this.deps = deps;
  }

  async handle({ kidId, referenceId }: Input): Promise<boolean> {
    return (await this.deps.references.load(kidId)).withdraw(referenceId);
  }
}
