import { z } from 'zod';

import { MATERIAL_FILE } from '../../../../shared/contracts/material.ts';
import { KidError } from '../../../domain/KidError.ts';
import { MaterialJob } from '../../../domain/material/MaterialJob.ts';
import type { Job } from '../../../domain/material/types.ts';
import { SHEET_PHOTOS } from '../../../domain/worksheets/Worksheet.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { forKid, kidId } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const MAX_PHOTO_BYTES = 25_000_000;
const MAX_NAME = 80;

type Photo = { name?: unknown; bytes: ArrayBuffer };
const isPhoto = (f: unknown): f is Photo => !!f && (f as Photo).bytes instanceof ArrayBuffer;

const photo = z
  .custom<Photo>(isPhoto, 'a photo has its bytes as an ArrayBuffer')
  .refine((f) => f.bytes.byteLength <= MAX_PHOTO_BYTES, forKid('Das Foto ist zu gross.'))
  .transform((f) => ({
    name: String(f.name ?? '')
      .trim()
      .slice(0, MAX_NAME),
    bytes: f.bytes,
  }))
  .refine((f) => MATERIAL_FILE.test(f.name), forKid('Nur Fotos (JPG, PNG, HEIC) oder PDF.'));

const schema = z.object({
  kidId,
  sheetId: z.string().regex(/^ws-[a-z0-9-]+$/, 'a worksheet id looks like ws-…'),
  files: z
    .array(photo)
    .min(1)
    .refine((list) => list.length <= SHEET_PHOTOS, forKid(`Höchstens ${SHEET_PHOTOS} Fotos, eins pro Seite.`)),
});
type Input = z.output<typeof schema>;

export const ReturnWorksheetCommand = defineCommand<true>()('ReturnWorksheet', schema, { contentLock: () => true });

export class ReturnWorksheetCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, files }: Input): Promise<true> {
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet) throw new KidError('Dieses Arbeitsblatt gibt es nicht.');
    const scans = files.map((file, i) => this.deps.files.addScan(kidId, sheetId, i + 1, file));
    sheet.giveBack(scans);
    const s = sheet.state;
    const job: Job = {
      id: this.deps.jobs.nextId(),
      kind: 'worksheet-check',
      worksheetId: s.id,
      file: scans[0],
      subjectId: s.subject,
      subject: s.subject,
      title: 'Blatt ' + s.code,
      status: 'running',
      created: this.deps.clock.now(),
    };
    this.deps.jobs.add(MaterialJob.queue(kidId, job, 'worksheets'));
    return true;
  }
}
