// RemoveKid.ts – The parents delete a kid: its Ibis stops, and its folder moves to deleted/ (nothing is lost by mistake).
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { KidDeps } from '../KidDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const RemoveKidCommand = defineCommand<true>()('RemoveKid', schema, { access: 'parents' });

export class RemoveKidCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    this.deps.ibis.stop(input.kidId);
    await this.deps.kids.remove(input.kidId);
    return true;
  }
}
