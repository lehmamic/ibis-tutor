// ShowSolution.ts – Ibis' tool show_solution: the solution and explanation; the task is over.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { IbisDeps } from "../IbisDeps.ts";
import { kidId, token, toolArgs } from "../../schemas.ts";

const schema = z.object({ kidId, token, args: toolArgs<object>() });
type Input = z.output<typeof schema>;

export const ShowSolutionCommand = defineCommand<unknown>()("ShowSolution", schema, { unitOfWork: false });

export class ShowSolutionCommandHandler implements RequestHandler<Input, unknown> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<unknown> {
    return Promise.resolve(this.deps.ibis.practice(input.token, input.kidId).showSolution());
  }
}
