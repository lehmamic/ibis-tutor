import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialContext, materialUploads } from '../materialSchemas.ts';
import { queueMaterial } from '../queueMaterial.ts';

const schema = z.object({ kidId, files: materialUploads, context: materialContext });
type Input = z.output<typeof schema>;

export const UploadMaterialCommand = defineCommand<true>()('UploadMaterial', schema, { contentLock: () => true });

export class UploadMaterialCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const files = this.deps.material.addUpload(input.kidId, input.files);
    await queueMaterial(this.deps, input.kidId, { source: 'file', files }, 'inbox', input.context);
    return true;
  }
}
