// compositionRoot.ts – Wires the layers together: the one place that knows them all. mediatorFor(actor) is how
// an entry point sends a request: the actor goes with it through the behaviors and the handler.
// The mediator is built on first use, so importing this file (from goals.ts, which topics.ts imports) runs nothing.
import type { Actor } from "../application/abstractions/ICurrentActor.ts";
import type { Mediator } from "../application/abstractions/Mediator.ts";
import { standardBehaviors } from "../application/behaviors/index.ts";
import { createMediator, register } from "../application/behaviors/createMediator.ts";
import type { GoalDeps } from "../application/goals/GoalDeps.ts";
import { AddAppointmentCommand, AddAppointmentCommandHandler } from "../application/goals/commands/AddAppointment.ts";
import { AddGoalCommand, AddGoalCommandHandler } from "../application/goals/commands/AddGoal.ts";
import { DeleteAppointmentCommand, DeleteAppointmentCommandHandler } from "../application/goals/commands/DeleteAppointment.ts";
import { PlanGoalCommand, PlanGoalCommandHandler } from "../application/goals/commands/PlanGoal.ts";
import { RemoveGoalCommand, RemoveGoalCommandHandler } from "../application/goals/commands/RemoveGoal.ts";
import { UpdateGoalCommand, UpdateGoalCommandHandler } from "../application/goals/commands/UpdateGoal.ts";
import { UpdatePlanStepCommand, UpdatePlanStepCommandHandler } from "../application/goals/commands/UpdatePlanStep.ts";
import { GetPlanQuery, GetPlanQueryHandler } from "../application/goals/queries/GetPlan.ts";
import { GetTodayQuery, GetTodayQueryHandler } from "../application/goals/queries/GetToday.ts";
import { AsyncActorContext } from "../infrastructure/actor/AsyncActorContext.ts";
import { parentsLock } from "../infrastructure/auth/ParentsLock.ts";
import { JsonPlanSettings } from "../infrastructure/catalogs/JsonPlanSettings.ts";
import { JsonSubjectCatalog } from "../infrastructure/catalogs/JsonSubjectCatalog.ts";
import { JsonTopicCatalog } from "../infrastructure/catalogs/JsonTopicCatalog.ts";
import { JsonlEventLog } from "../infrastructure/events/JsonlEventLog.ts";
import { dataFolder } from "../infrastructure/persistence/DataFolder.ts";
import { JsonGoalRepository } from "../infrastructure/persistence/JsonGoalRepository.ts";
import { StorageLockManager } from "../infrastructure/persistence/StorageLockManager.ts";
import { consoleLogger } from "../infrastructure/system/ConsoleLogger.ts";
import { idGenerator, systemClock } from "../infrastructure/system/SystemClock.ts";

function build(): { mediator: Mediator; actors: AsyncActorContext } {
  const actors = new AsyncActorContext(parentsLock);
  const goals = new JsonGoalRepository();
  const deps: GoalDeps = {
    goals,
    topics: new JsonTopicCatalog(),
    subjects: new JsonSubjectCatalog(),
    planSettings: new JsonPlanSettings(),
    clock: systemClock,
    ids: idGenerator,
    actor: actors,
  };
  const behaviors = standardBehaviors({
    logger: consoleLogger,
    actor: actors,
    folder: dataFolder,
    locks: new StorageLockManager(),
    participants: [goals],
    events: new JsonlEventLog(consoleLogger),
  });
  const mediator = createMediator(
    [
      register(AddGoalCommand, new AddGoalCommandHandler(deps)),
      register(UpdateGoalCommand, new UpdateGoalCommandHandler(deps)),
      register(RemoveGoalCommand, new RemoveGoalCommandHandler(deps)),
      register(PlanGoalCommand, new PlanGoalCommandHandler(deps)),
      register(UpdatePlanStepCommand, new UpdatePlanStepCommandHandler(deps)),
      register(AddAppointmentCommand, new AddAppointmentCommandHandler(deps)),
      register(DeleteAppointmentCommand, new DeleteAppointmentCommandHandler(deps)),
      register(GetPlanQuery, new GetPlanQueryHandler(deps)),
      register(GetTodayQuery, new GetTodayQueryHandler(deps)),
    ],
    behaviors,
  );
  return { mediator, actors };
}

let built: ReturnType<typeof build> | null = null;

export function mediatorFor(actor: Actor): Mediator {
  return {
    send(type, input) {
      built ??= build();
      const { mediator, actors } = built;
      return actors.run(actor, () => mediator.send(type, input));
    },
  };
}
