// ListMaterial.ts – Every material of a kid with what its job knows (subject, topic, status).
import { z } from 'zod';

import type { MaterialEntry } from '../../../domain/material/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListMaterialQuery = defineQuery<MaterialEntry[]>()('ListMaterial', schema);

export class ListMaterialQueryHandler implements RequestHandler<Input, MaterialEntry[]> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<MaterialEntry[]> {
    return this.deps.material.list(input.kidId);
  }
}
