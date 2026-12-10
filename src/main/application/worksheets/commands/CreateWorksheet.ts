// CreateWorksheet.ts – A sheet by the fixed rule: for a plan step, a goal (with an optional topic) or a subject. The PDF opens
// for the kid, and Ibis hears about it (WorksheetMade). Ibis makes its own sheets with its tool create_worksheet
// (ComposeWorksheet).
import { z } from 'zod';

import type { WorksheetRecord } from '../../../domain/worksheets/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId } from '../../schemas.ts';
import { sheetByRule } from '../makeWorksheet.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({
  kidId,
  stepId: filledText(60),
  subjectId: filledText(20),
  goalId: filledText(60),
  topicId: filledText(60),
  wholeSubject: z
    .unknown()
    .optional()
    .transform((v) => v === true),
});
type Input = z.output<typeof schema>;

export const CreateWorksheetCommand = defineCommand<WorksheetRecord>()('CreateWorksheet', schema);

export class CreateWorksheetCommandHandler implements RequestHandler<Input, WorksheetRecord> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<WorksheetRecord> {
    const { kidId, ...sheetFor } = input;
    const sheet = await sheetByRule(this.deps, kidId, sheetFor);
    this.deps.opener.open(this.deps.files.pdfPath(kidId, sheet.state.id));
    return sheet.state;
  }
}
