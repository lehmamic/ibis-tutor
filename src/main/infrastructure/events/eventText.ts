// eventText.ts – The one place where a domain event becomes the English sentence Ibis reads (ADR-003).
import type { DomainEvent } from "../../domain/DomainEvent.ts";
import type { GoalEvent, NamedTopic } from "../../domain/goals/events.ts";

const named = (topics: NamedTopic[]) => topics.map((t) => `«${t.name}» (${t.id})`).join(", ");

export function eventText(event: DomainEvent): string | undefined {
  const e = event as GoalEvent;
  switch (e.type) {
    case "GoalAdded":
      return `Kid added goal "${e.title}" (${e.goalId})${e.date ? " for " + e.date : ""}${e.newTopics.length ? ` with the new topic(s) ${named(e.newTopics)}` : ""}. A first plan with ${e.steps} steps was made by the fixed rule.`;
    case "GoalChanged": {
      const { before, after } = e;
      const what = [
        before.title !== after.title && `title "${before.title}" → "${after.title}"`,
        before.date !== after.date && `date ${before.date ?? "none"} → ${after.date ?? "none"}`,
        before.topicIds.join() !== after.topicIds.join() && `topicIds [${before.topicIds.join(", ")}] → [${after.topicIds.join(", ")}]`,
        e.newTopics.length && `new topic(s) ${named(e.newTopics)}`,
      ].filter(Boolean).join(", ");
      return `Kid changed goal "${after.title}" (${e.goalId})${what ? ": " + what : ""}.${e.removedSteps ? ` ${e.removedSteps} open steps on or after the new date were removed.` : ""} Check the plan and re-plan if needed.`;
    }
    case "GoalRemoved":
      return `Kid deleted goal "${e.title}" (${e.goalId}). Its open steps are gone.`;
    case "PlanStepChanged":
      return `Kid ${e.change === "moved" ? "moved to " + e.date : e.change} step "${e.title}" (${e.stepId}).`;
    case "HomeworkAdded":
      return `Kid added homework "${e.title}" for ${e.date}.`;
    case "AppointmentDeleted":
      return `Kid deleted the ${e.kind} "${e.title}" on ${e.date}.`;
    default:
      return undefined;
  }
}
