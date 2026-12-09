// GetPracticeScope.ts – The scope of a practice, a sheet or a list for Ibis (shared/topics.ts, practiceScope): a plan
// step's topic, else its goal's topics; one topic; a goal's topics. Live ids; [] is the whole subject, and so is
// undefined (nothing asked for). The errors are English: they go back to Claude, which can fix its tool call.
import { z } from "zod";
import { practiceScope } from "../../../../shared/views/topics.ts";
import { defineQuery, type RequestHandler } from "../../abstractions/Mediator.ts";
import { filledText, kidId, text } from "../../goals/schemas.ts";
import type { TopicDeps } from "../TopicDeps.ts";

const schema = z.object({ kidId, subjectId: text(20), stepId: filledText(60), topicId: filledText(60), goalId: filledText(60) });
type Input = z.output<typeof schema>;

export const GetPracticeScopeQuery = defineQuery<string[] | undefined>()("GetPracticeScope", schema);

export class GetPracticeScopeQueryHandler implements RequestHandler<Input, string[] | undefined> {
  private readonly deps: Pick<TopicDeps, "topics" | "goals">;

  constructor(deps: Pick<TopicDeps, "topics" | "goals">) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, stepId, topicId, goalId }: Input): Promise<string[] | undefined> {
    const [book, goals] = await Promise.all([this.deps.topics.read(kidId), this.deps.goals.read(kidId)]);
    const topics = book.list();
    if (stepId) {
      const step = goals.step(stepId);
      if (!step || step.state.subject !== subjectId) throw new Error(`Unknown step ${stepId} for subject ${subjectId}.`);
      return practiceScope(topics, step.state, goals.goal(step.goalId)?.state);
    }
    if (topicId) {
      const topic = book.canonical(topicId);
      if (!topic || topic.subject !== subjectId) throw new Error(`Unknown topic ${topicId} for subject ${subjectId}. Use a topic id of this subject from get_overview, or leave topicId out.`);
      return [topic.id];
    }
    if (goalId) {
      const goal = goals.goal(goalId);
      if (!goal || goal.subject !== subjectId) throw new Error(`Unknown goal ${goalId} for subject ${subjectId}.`);
      return practiceScope(topics, undefined, goal.state);
    }
    return undefined;
  }
}
