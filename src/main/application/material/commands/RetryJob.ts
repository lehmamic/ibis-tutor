// RetryJob.ts – A job that failed starts again («Nochmals versuchen»). Claude works in the background.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { MaterialDeps } from "../MaterialDeps.ts";
import { kidId, text } from "../../schemas.ts";

const schema = z.object({ kidId, jobId: text(60) });
type Input = z.output<typeof schema>;

export const RetryJobCommand = defineCommand<true>()("RetryJob", schema, { unitOfWork: false });

export class RetryJobCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<true> {
    this.deps.jobs.retryJob(input.kidId, input.jobId, () => this.deps.window.news("inbox")).catch(() => {});
    return Promise.resolve(true);
  }
}
