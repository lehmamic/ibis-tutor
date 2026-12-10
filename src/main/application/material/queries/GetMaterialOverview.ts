// GetMaterialOverview.ts – For the parents: subject → topic → material, each with how well the kid solves its tasks.
import { z } from 'zod';

import type { MaterialTree } from '../../../../shared/views/material.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetMaterialOverviewQuery = defineQuery<MaterialTree>()('GetMaterialOverview', schema, {
  access: 'parents',
});

export class GetMaterialOverviewQueryHandler implements RequestHandler<Input, MaterialTree> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<MaterialTree> {
    return this.deps.material.overview(input.kidId);
  }
}
