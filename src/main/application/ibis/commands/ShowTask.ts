// ShowTask.ts – Ibis' tool show_task: an approved task or a flashcard on the kid's screen (either taskId or wordId).
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { IbisDeps } from "../IbisDeps.ts";
import { kidId, token, toolArgs } from "../../schemas.ts";

const schema = z.object({ kidId, token, args: toolArgs<{ taskId?: string; wordId?: string }>().refine((a) => !!a.taskId !== !!a.wordId, "Give either taskId or wordId.") });
type Input = z.output<typeof schema>;

export const ShowTaskCommand = defineCommand<object>()("ShowTask", schema, { unitOfWork: false });

export class ShowTaskCommandHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    return Promise.resolve(this.deps.ibis.practice(input.token, input.kidId).showTask(input.args));
  }
}
