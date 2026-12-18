import { z } from 'zod';

import { MAX_HOMEWORK_ASK } from '../../../../shared/contracts/material.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialContext, materialUploads } from '../materialSchemas.ts';
import { queueMaterial } from '../queueMaterial.ts';

const schema = z.object({
  kidId,
  files: materialUploads,
  context: materialContext,
  ask: filledText(MAX_HOMEWORK_ASK),
});
type Input = z.output<typeof schema>;

export const UploadHomeworkCommand = defineCommand<true>()('UploadHomework', schema, { contentLock: () => true });

export class UploadHomeworkCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle({ kidId, files, context, ask }: Input): Promise<true> {
    const saved = this.deps.material.addUpload(kidId, files);
    await queueMaterial(this.deps, kidId, { source: 'file', files: saved }, 'inbox', context, ask ? { ask } : {});
    return true;
  }
}
