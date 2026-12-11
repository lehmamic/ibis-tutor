import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';

const schema = z.object({ kidId, materialId: text(60), file: text(200) });
type Input = z.output<typeof schema>;

export const GetMaterialPreviewQuery = defineQuery<string | null>()('GetMaterialPreview', schema);

export class GetMaterialPreviewQueryHandler implements RequestHandler<Input, string | null> {
  private readonly deps: Pick<MaterialDeps, 'materials' | 'material'>;

  constructor(deps: Pick<MaterialDeps, 'materials' | 'material'>) {
    this.deps = deps;
  }

  // Why only a file of this material: the name comes from the window, and no other file of the kid may be read.
  async handle({ kidId, materialId, file }: Input): Promise<string | null> {
    const entry = (await this.deps.materials.list(kidId)).find((m) => m.id === materialId);
    const saved = entry?.files.find((f) => f.replace(/^.*[\\/]/, '') === file);
    return saved ? this.deps.material.preview(kidId, saved) : null;
  }
}
