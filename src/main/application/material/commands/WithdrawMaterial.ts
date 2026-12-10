// WithdrawMaterial.ts – The parents take material back: its tasks and words leave practising, its job is rejected, and
// the topic it was in may go away (leaveTopic). Material whose job file is gone just goes.
import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { MATERIAL_GONE } from '../../../domain/material/MaterialEntry.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import { leaveTopic } from '../../topics/leaveTopic.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';

const schema = z.object({ kidId, materialId: text(60) });
type Input = z.output<typeof schema>;

export const WithdrawMaterialCommand = defineCommand<true>()('WithdrawMaterial', schema, {
  access: 'parents',
  contentLock: () => true,
});

export class WithdrawMaterialCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const entry = await this.deps.materials.load(input.kidId, input.materialId);
    if (!entry) throw new KidError(MATERIAL_GONE);
    await this.deps.material.removeContent(input.kidId, input.materialId);
    entry.withdraw();
    if (entry.job) await this.deps.jobs.save(entry.job);
    const job = entry.job?.state;
    if (job)
      await leaveTopic(
        this.deps.topicContent,
        await this.deps.topics.load(input.kidId),
        () => this.deps.goals.load(input.kidId),
        job.topicId,
        undefined,
        job.id,
      );
    return true;
  }
}
