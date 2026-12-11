import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { MATERIAL_GONE } from '../../../domain/material/MaterialEntry.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, kidIssue, text } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialUploads } from '../materialSchemas.ts';

const oneUpload = materialUploads.transform((files, ctx) => {
  if (files.length !== 1) kidIssue(ctx, 'Wähl genau eine Datei.');
  return files;
});

const schema = z.object({ kidId, materialId: text(60), file: text(200), upload: oneUpload });
type Input = z.output<typeof schema>;

export const ReplaceMaterialFileCommand = defineCommand<true>()('ReplaceMaterialFile', schema, {
  access: 'parents',
  contentLock: () => true,
});

export class ReplaceMaterialFileCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const entry = await this.deps.materials.load(input.kidId, input.materialId);
    if (!entry) throw new KidError(MATERIAL_GONE);
    const [saved] = this.deps.material.addUpload(input.kidId, input.upload);
    entry.replaceFile(input.file, saved);
    if (entry.job) await this.deps.jobs.save(entry.job);
    return true;
  }
}
