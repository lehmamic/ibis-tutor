// AddMaterialText.ts – The kid types topics or examples to learn (or tells Ibis, add_material_text): Claude reads it in the
// background like a photo, and the parents approve it. The window clips the text at 4000 characters; Ibis gets an
// error for a longer one.
import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialContext } from '../materialSchemas.ts';
import { queueMaterial } from '../queueMaterial.ts';

const schema = z.object({ kidId, text: z.unknown().transform((v) => String(v ?? '')), context: materialContext });
type Input = z.output<typeof schema>;

export const AddMaterialTextCommand = defineCommand<true>()('AddMaterialText', schema, { contentLock: () => true });

export class AddMaterialTextCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    // What Ibis sent: the plan view loads again when it is read (Ibis tells the kid); the kid's own: the inbox.
    const area = this.deps.actor.actor === 'ibis' ? 'plan' : 'inbox';
    const text = input.text.trim();
    if (text.length < 10 || text.length > 4000) throw new KidError('Schreib zwischen 10 und 4000 Zeichen.');
    await queueMaterial(this.deps, input.kidId, { source: 'text', text }, area, input.context);
    return true;
  }
}
