// StartPracticeFromTalk.ts – Ibis' tool start_practice: a practice with Ibis starts, and the panel belongs to it.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { PracticeStart } from "../../../../shared/contracts/inputs.ts";
import type { IbisDeps } from "../IbisDeps.ts";
import { kidId, token, toolArgs } from "../../schemas.ts";

const schema = z.object({ kidId, token, args: toolArgs<PracticeStart>() });
type Input = z.output<typeof schema>;

export const StartPracticeFromTalkCommand = defineCommand<unknown>()("StartPracticeFromTalk", schema, { unitOfWork: false });

export class StartPracticeFromTalkCommandHandler implements RequestHandler<Input, unknown> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<unknown> {
    return Promise.resolve(this.deps.ibis.talk(input.token, input.kidId).startPractice(input.args));
  }
}
