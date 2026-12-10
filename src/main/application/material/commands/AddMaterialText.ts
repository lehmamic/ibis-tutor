import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialContext } from '../materialSchemas.ts';
import { queueMaterial } from '../queueMaterial.ts';

const MAX_MATERIAL_TEXT = 4000;
const MIN_MATERIAL_TEXT = 10;

const schema = z.object({
  kidId,
  text: z.unknown().transform((v) =>
    String(v ?? '')
      .trim()
      .slice(0, MAX_MATERIAL_TEXT),
  ),
  context: materialContext,
});
type Input = z.output<typeof schema>;

export const AddMaterialTextCommand = defineCommand<true>()('AddMaterialText', schema, { contentLock: () => true });

export class AddMaterialTextCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const area = this.deps.actor.actor === 'ibis' ? 'plan' : 'inbox';
    if (input.text.length < MIN_MATERIAL_TEXT) throw new KidError('Schreib mindestens 10 Zeichen.');
    await queueMaterial(this.deps, input.kidId, { source: 'text', text: input.text }, area, input.context);
    return true;
  }
}
