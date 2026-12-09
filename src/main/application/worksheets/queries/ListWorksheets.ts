// ListWorksheets.ts – The kid's worksheets, newest first.
import { z } from "zod";
import { defineQuery, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { WorksheetRecord } from "../../../../shared/views/worksheets.ts";
import type { MaterialDeps } from "../../material/MaterialDeps.ts";
import { kidId } from "../../schemas.ts";

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListWorksheetsQuery = defineQuery<WorksheetRecord[]>()("ListWorksheets", schema);

export class ListWorksheetsQueryHandler implements RequestHandler<Input, WorksheetRecord[]> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<WorksheetRecord[]> {
    return this.deps.worksheets.list(input.kidId);
  }
}
