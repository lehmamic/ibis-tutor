// CreateIbisWorksheet.ts – Ibis' tool create_worksheet: a sheet Ibis puts together (approved tasks and checked variants).
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { IbisDeps } from "../IbisDeps.ts";
import { kidId, token, toolArgs } from "../../schemas.ts";

const schema = z.object({ kidId, token, args: toolArgs<object>() });
type Input = z.output<typeof schema>;

export const CreateIbisWorksheetCommand = defineCommand<object>()("CreateIbisWorksheet", schema, { unitOfWork: false });

export class CreateIbisWorksheetCommandHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    return Promise.resolve(this.deps.ibis.talk(input.token, input.kidId).createWorksheet(input.args));
  }
}
