import { z } from 'zod';

import { MAX_MATERIAL_TEXT, MIN_MATERIAL_TEXT, TOO_SHORT_TEXT } from '../../../../shared/contracts/material.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { forKid, kidId, requiredText, token } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialContext } from '../materialSchemas.ts';
import { queueMaterial } from '../queueMaterial.ts';

export const addMaterialTextArgs = {
  text: requiredText(MAX_MATERIAL_TEXT).refine((t) => t.length >= MIN_MATERIAL_TEXT, forKid(TOO_SHORT_TEXT)),
};

const schema = z.object({ kidId, token: token.optional(), ...addMaterialTextArgs, context: materialContext });
type Input = z.output<typeof schema>;

export const AddMaterialTextCommand = defineCommand<true>()('AddMaterialText', schema, { contentLock: () => true });

export class AddMaterialTextCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const area = this.deps.actor.actor === 'ibis' ? 'plan' : 'inbox';
    await queueMaterial(this.deps, input.kidId, { source: 'text', text: input.text }, area, input.context);
    return true;
  }
}
