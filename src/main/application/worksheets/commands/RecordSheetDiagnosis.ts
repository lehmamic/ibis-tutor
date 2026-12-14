import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { SHEET_ID } from '../sheetSchemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

// Why unknown: this is Claude's answer; the sheet keeps only what fits its own wrong tasks.
const schema = z.object({ kidId, sheetId: SHEET_ID, answer: z.unknown() });
type Input = z.output<typeof schema>;

export const RecordSheetDiagnosisCommand = defineCommand<number>()('RecordSheetDiagnosis', schema);

type Deps = Pick<WorksheetDeps, 'worksheets' | 'subjects' | 'sessions'>;

export class RecordSheetDiagnosisCommandHandler implements RequestHandler<Input, number> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, answer }: Input): Promise<number> {
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet) return 0;
    const { subject: id, sessionFile } = sheet.state;
    const subject = (await this.deps.subjects.read(kidId)).byId(id);
    const found = sheet.diagnose(answer, subject ?? { id });
    if (found.length && sessionFile) (await this.deps.sessions.load(kidId, sessionFile))?.diagnose(found);
    return found.length;
  }
}
