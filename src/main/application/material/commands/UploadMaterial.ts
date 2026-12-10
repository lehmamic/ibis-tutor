// UploadMaterial.ts – The kid uploads photos or PDFs. All files of one upload are one material (one job, one approval).
// No subject to choose first, Claude finds it; from a subject or topic page the upload keeps that subject and
// topic. Returns once the job is written (a subject or topic that is gone is an error the page shows); Claude
// reads once the command is saved. The files go when the material could not be made.
import { z } from 'zod';

import {
  MAX_FILE_BYTES,
  MAX_MATERIAL_FILES,
  MAX_UPLOAD_BYTES,
  TOO_BIG_FILE,
  TOO_BIG_UPLOAD,
} from '../../../../shared/contracts/material.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialContext } from '../materialSchemas.ts';
import { queueMaterial } from '../queueMaterial.ts';

type Upload = { name: string; bytes: ArrayBuffer };
const isUpload = (f: unknown): f is Upload =>
  !!f && typeof f === 'object' && (f as Upload).bytes instanceof ArrayBuffer;

const schema = z.object({ kidId, files: z.unknown(), context: materialContext });
type Input = z.output<typeof schema>;

export const UploadMaterialCommand = defineCommand<true>()('UploadMaterial', schema, { contentLock: () => true });

export class UploadMaterialCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const files = Array.isArray(input.files) ? input.files : [];
    if (!files.length) throw new KidError('Wähl mindestens eine Datei.');
    if (files.length > MAX_MATERIAL_FILES) throw new KidError(`Höchstens ${MAX_MATERIAL_FILES} Dateien auf einmal.`);
    if (!files.every(isUpload) || files.some((f) => f.bytes.byteLength > MAX_FILE_BYTES))
      throw new KidError(TOO_BIG_FILE);
    if (files.reduce((n, f) => n + f.bytes.byteLength, 0) > MAX_UPLOAD_BYTES) throw new KidError(TOO_BIG_UPLOAD);
    const saved = await this.deps.material.saveUpload(
      input.kidId,
      files.map((f) => ({ name: String(f.name), bytes: f.bytes })),
    );
    try {
      await queueMaterial(this.deps, input.kidId, { source: 'file', files: saved.names }, 'inbox', input.context);
    } catch (e) {
      await saved.remove();
      throw e;
    }
    return true;
  }
}
