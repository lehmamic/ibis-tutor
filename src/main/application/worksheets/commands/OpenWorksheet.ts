// OpenWorksheet.ts – Opens the PDF of a sheet with the computer's own program.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { MaterialDeps } from "../../material/MaterialDeps.ts";
import { kidId } from "../../schemas.ts";

const schema = z.object({ kidId, sheetId: z.string().regex(/^ws-[a-z0-9-]+$/, "a worksheet id looks like ws-…") });
type Input = z.output<typeof schema>;

export const OpenWorksheetCommand = defineCommand<true>()("OpenWorksheet", schema, { unitOfWork: false });

export class OpenWorksheetCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<true> {
    this.deps.files.open(this.deps.worksheets.pdf(input.kidId, input.sheetId));
    return Promise.resolve(true);
  }
}
