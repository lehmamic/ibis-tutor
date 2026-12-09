// MakeExercises.ts – The kid asks for new exercises on a topic. Returns once the job is written (a topic that is gone is an
// error the page shows); Claude works in the background. Ibis hears about it.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { ExercisesRequested } from "../../../domain/material/events.ts";
import type { MaterialDeps } from "../MaterialDeps.ts";
import { kidId, text } from "../../schemas.ts";

const schema = z.object({ kidId, subjectId: text(20), topicId: text(60) });
type Input = z.output<typeof schema>;

export const MakeExercisesCommand = defineCommand<true>()("MakeExercises", schema, { unitOfWork: false });

export class MakeExercisesCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const job = await this.deps.jobs.makeExercises(input.kidId, input.subjectId, () => this.deps.window.news("inbox"), input.topicId);
    const event: ExercisesRequested = { type: "ExercisesRequested", ...(job.topicId ? { topicId: job.topicId } : {}), jobId: job.id };
    await this.deps.events.write(input.kidId, [event]);
    return true;
  }
}
