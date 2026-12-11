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
    const pdf = this.deps.files.pdfPath(kidId, sheet.state.id);
    await this.deps.afterCommit.run(kidId, () => this.deps.opener.open(pdf));
    return sheet.state;
  }
}
