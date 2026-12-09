// StartIbisPractice.ts – The kid starts a practice with Ibis (a step, a goal, a topic or a subject; learn or a test on screen).
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import { practiceStart } from "../ibisSchemas.ts";
import type { IbisDeps } from "../IbisDeps.ts";
import { kidId } from "../../schemas.ts";

const schema = z.object({ kidId, start: practiceStart });
type Input = z.output<typeof schema>;

export const StartIbisPracticeCommand = defineCommand<string>()("StartIbisPractice", schema, { unitOfWork: false });

export class StartIbisPracticeCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<string> {
    return (await this.deps.ibis.host(input.kidId)).startPractice(input.start);
  }
}
