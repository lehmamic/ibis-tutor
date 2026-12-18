import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import type { WorksheetRecord } from '../../../domain/worksheets/types.ts';
import { scansOf } from '../../../domain/worksheets/Worksheet.ts';
import { schoolWayOf } from '../../../domain/workspace/schoolWays.ts';
import type { SheetPart } from '../../abstractions/IWorksheetFiles.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { SHEET_ID } from '../sheetSchemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';
import { worksheetView } from '../worksheetView.ts';

export const OPEN_PARTS = ['sheet', 'solutions', 'scan'] as const;

const schema = z.object({
  kidId,
  sheetId: SHEET_ID,
  part: z.enum(OPEN_PARTS).default('sheet'),
  page: z.number().int().min(1).default(1),
});
type Input = z.output<typeof schema>;

export const OpenWorksheetCommand = defineCommand<true>()('OpenWorksheet', schema, { contentLock: () => true });

type Deps = Pick<WorksheetDeps, 'worksheets' | 'files' | 'opener' | 'afterCommit' | 'subjects' | 'notes' | 'clock'>;

// Why it renders a PDF: sheets made before the solution sheet was its own PDF, or a deleted file, still open.
// Why the solutions every time: the way from school comes from feedback given after the sheet was made.
export class OpenWorksheetCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, part, page }: Input): Promise<true> {
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet) throw new KidError('Dieses Arbeitsblatt gibt es nicht mehr.');
    const file =
      part === 'scan' ? this.#scan(kidId, scansOf(sheet.state)[page - 1]) : await this.#pdf(kidId, sheet.state, part);
    if (part === 'sheet') sheet.markPrinted(this.deps.clock.now());
    await this.deps.afterCommit.run(kidId, () => this.deps.opener.open(file));
    return true;
  }

  #scan(kidId: string, scan: string | undefined): string {
    if (!scan) throw new KidError('Dieses Foto gibt es nicht.');
    return this.deps.files.scanPath(kidId, scan);
  }

  async #pdf(kidId: string, sheet: WorksheetRecord, part: SheetPart): Promise<string> {
    if (part === 'solutions' || !(await this.deps.files.hasPdf(kidId, sheet.id, part))) {
      const subject = (await this.deps.subjects.read(kidId)).byId(sheet.subject);
      const view = worksheetView(sheet, {
        subjectName: subject?.name ?? '',
        schoolWay: schoolWayOf((await this.deps.notes.read(kidId)).list()),
      });
      await this.deps.files.addPdf(kidId, sheet, view, [part]);
    }
    return this.deps.files.pdfPath(kidId, sheet.id, part);
  }
}
