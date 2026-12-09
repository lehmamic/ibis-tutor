// ClarifyWorksheetItem.ts – After a check with unsure items Ibis asked the kid what was written at task n (resolve_unsure): the item
// counts now.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { MaterialDeps } from "../../material/MaterialDeps.ts";
import { kidId } from "../../schemas.ts";

const schema = z.object({ kidId, worksheetId: z.string(), n: z.number().int().min(1), correct: z.boolean() });
type Input = z.output<typeof schema>;

export const ClarifyWorksheetItemCommand = defineCommand<string>()("ClarifyWorksheetItem", schema, { unitOfWork: false });

export class ClarifyWorksheetItemCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<string> {
    return this.deps.worksheets.clarify(input.kidId, input.worksheetId, input.n, input.correct);
  }
}
