// CreateWorksheet.ts – A sheet by the fixed rule: for a plan step, a goal (with an optional topic) or a subject. The PDF opens
// for the kid, and Ibis hears about it. Ibis makes its own sheets with its tool create_worksheet.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { WorksheetRecord } from "../../../../shared/views/worksheets.ts";
import type { WorksheetMade } from "../../../domain/worksheets/events.ts";
import type { MaterialDeps } from "../../material/MaterialDeps.ts";
import { filledText, kidId } from "../../schemas.ts";

const schema = z.object({ kidId, stepId: filledText(60), subjectId: filledText(20), goalId: filledText(60), topicId: filledText(60), wholeSubject: z.unknown().optional().transform((v) => v === true) });
type Input = z.output<typeof schema>;

export const CreateWorksheetCommand = defineCommand<WorksheetRecord>()("CreateWorksheet", schema, { unitOfWork: false });

export class CreateWorksheetCommandHandler implements RequestHandler<Input, WorksheetRecord> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<WorksheetRecord> {
    const { kidId, ...sheetFor } = input;
    const sheet = await this.deps.worksheets.fallback(kidId, sheetFor);
    const event: WorksheetMade = { type: "WorksheetMade", sheetId: sheet.id, code: sheet.code, title: sheet.title, ...(sheet.stepId ? { stepId: sheet.stepId } : {}) };
    await this.deps.events.write(kidId, [event]);
    this.deps.files.open(this.deps.worksheets.pdf(kidId, sheet.id));
    return sheet;
  }
}
