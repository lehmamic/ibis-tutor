import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { MATERIAL_GONE } from '../../../domain/material/MaterialEntry.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { withdrawEntry } from '../withdrawEntry.ts';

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
    await withdrawEntry(this.deps, input.kidId, entry);
    return true;
  }
}
