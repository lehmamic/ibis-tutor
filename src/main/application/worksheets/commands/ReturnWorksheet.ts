// ReturnWorksheet.ts – The filled-in sheet comes back as a photo (only once: a double click gives it back once).
// Claude checks it in the background: a job that is on disk before it starts, so it survives a crash.
import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { MaterialJob } from '../../../domain/material/MaterialJob.ts';
import type { Job } from '../../../domain/material/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const MAX_PHOTO_BYTES = 25_000_000;

const schema = z.object({
  kidId,
  sheetId: z.string().regex(/^ws-[a-z0-9-]+$/, 'a worksheet id looks like ws-…'),
  file: z.unknown(),
});
type Input = z.output<typeof schema>;

export const ReturnWorksheetCommand = defineCommand<true>()('ReturnWorksheet', schema, { contentLock: () => true });

export class ReturnWorksheetCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, file: upload }: Input): Promise<true> {
    const file = upload as { name?: unknown; bytes?: unknown } | null;
    if (!(file?.bytes instanceof ArrayBuffer) || file.bytes.byteLength > MAX_PHOTO_BYTES)
      throw new KidError('Das Foto ist zu gross.');
    const scan = this.deps.files.scanName(
      sheetId,
      String(file.name ?? '')
        .trim()
        .slice(0, 80),
    );
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet) throw new KidError('Dieses Arbeitsblatt gibt es nicht.');
    sheet.giveBack(scan);
    await this.deps.files.saveScan(kidId, scan, file.bytes);
    const s = sheet.state;
    const job: Job = {
      id: this.deps.jobs.nextId(),
      kind: 'worksheet-check',
      worksheetId: s.id,
      file: scan,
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
