// ListTasks.ts – Approved tasks of a subject for Ibis (list_tasks): with how often they went right or wrong lately.
// topicIds: only these topics (the scope of a step, a goal or a topic; GetPracticeScope).
import { z } from "zod";
import { defineQuery, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { TaskFilter } from "../../abstractions/IContentLibrary.ts";
import type { IbisDeps } from "../IbisDeps.ts";
import { kidId, toolArgs } from "../../schemas.ts";

const schema = z.object({ kidId, subjectId: z.string(), filter: toolArgs<TaskFilter>(), topicIds: z.array(z.string()).optional() });
type Input = z.output<typeof schema>;

export const ListTasksQuery = defineQuery<object>()("ListTasks", schema);

export class ListTasksQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    return this.deps.library.listTasks(input.kidId, input.subjectId, input.filter, input.topicIds);
  }
}
