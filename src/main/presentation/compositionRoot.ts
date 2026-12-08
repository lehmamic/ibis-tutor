// compositionRoot.ts – Wires the layers together: the one place that knows them all. mediatorFor(actor) is how
// an entry point sends a request: the actor goes with it through the behaviors and the handler.
// The mediator is built on first use, so importing this file (from goals.ts) runs nothing. tellIbis is how an entry
// point that is not moved yet tells Ibis what the kid did (a typed domain event, written like the UnitOfWork does).
import type { Actor } from "../application/abstractions/ICurrentActor.ts";
import type { Mediator } from "../application/abstractions/Mediator.ts";
import type { KidEvent } from "../domain/kids/events.ts";
import type { MaterialEvent } from "../domain/material/events.ts";
import type { SubjectEvent } from "../domain/subjects/events.ts";
import type { WorksheetEvent } from "../domain/worksheets/events.ts";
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
import type { TopicDeps } from "../application/topics/TopicDeps.ts";
import { AddTopicCommand, AddTopicCommandHandler } from "../application/topics/commands/AddTopic.ts";
import { MergeTopicsCommand, MergeTopicsCommandHandler } from "../application/topics/commands/MergeTopics.ts";
import { MoveMaterialCommand, MoveMaterialCommandHandler } from "../application/topics/commands/MoveMaterial.ts";
import { RenameTopicCommand, RenameTopicCommandHandler } from "../application/topics/commands/RenameTopic.ts";
import { SetTopicStatusCommand, SetTopicStatusCommandHandler } from "../application/topics/commands/SetTopicStatus.ts";
import { GetPracticeScopeQuery, GetPracticeScopeQueryHandler } from "../application/topics/queries/GetPracticeScope.ts";
import { GetTopicStatsQuery, GetTopicStatsQueryHandler } from "../application/topics/queries/GetTopicStats.ts";
import { ContentFollowsTopicMerge } from "../application/topics/reactions/ContentFollowsTopicMerge.ts";
import { GoalsFollowTopicMerge } from "../application/topics/reactions/GoalsFollowTopicMerge.ts";
import { AsyncActorContext } from "../infrastructure/actor/AsyncActorContext.ts";
import { parentsLock } from "../infrastructure/auth/ParentsLock.ts";
import { JsonPlanSettings } from "../infrastructure/catalogs/JsonPlanSettings.ts";
import { JsonSubjectCatalog } from "../infrastructure/catalogs/JsonSubjectCatalog.ts";
import { FileTopicContent } from "../infrastructure/content/FileTopicContent.ts";
import { JsonlEventLog } from "../infrastructure/events/JsonlEventLog.ts";
import { dataFolder } from "../infrastructure/persistence/DataFolder.ts";
import { JsonGoalRepository } from "../infrastructure/persistence/JsonGoalRepository.ts";
import { JsonTopicRepository } from "../infrastructure/persistence/JsonTopicRepository.ts";
import { StorageLockManager } from "../infrastructure/persistence/StorageLockManager.ts";
import { consoleLogger } from "../infrastructure/system/ConsoleLogger.ts";
import { idGenerator, systemClock } from "../infrastructure/system/SystemClock.ts";

const eventLog = new JsonlEventLog(consoleLogger);

function build(): { mediator: Mediator; actors: AsyncActorContext } {
  const actors = new AsyncActorContext(parentsLock);
  const goals = new JsonGoalRepository();
  const topics = new JsonTopicRepository();
  const content = new FileTopicContent();
  const subjects = new JsonSubjectCatalog();
  const deps: GoalDeps = {
    goals,
    topics,
    subjects,
    planSettings: new JsonPlanSettings(),
    clock: systemClock,
    ids: idGenerator,
    actor: actors,
  };
  const topicDeps: TopicDeps = { topics, goals, content, subjects, clock: systemClock, ids: idGenerator };
  const behaviors = standardBehaviors({
    logger: consoleLogger,
    actor: actors,
    folder: dataFolder,
    locks: new StorageLockManager(),
    // topics before goals: a goal never points to a topic that is not saved yet
    participants: [topics, goals],
    events: eventLog,
    reactions: [new ContentFollowsTopicMerge(content), new GoalsFollowTopicMerge(goals)],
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
      register(AddTopicCommand, new AddTopicCommandHandler(topicDeps)),
      register(RenameTopicCommand, new RenameTopicCommandHandler(topicDeps)),
      register(SetTopicStatusCommand, new SetTopicStatusCommandHandler(topicDeps)),
      register(MergeTopicsCommand, new MergeTopicsCommandHandler(topicDeps)),
      register(MoveMaterialCommand, new MoveMaterialCommandHandler(topicDeps)),
      register(GetPracticeScopeQuery, new GetPracticeScopeQueryHandler(topicDeps)),
      register(GetTopicStatsQuery, new GetTopicStatsQueryHandler(topicDeps)),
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

export function tellIbis(kidId: string, event: KidEvent | SubjectEvent | MaterialEvent | WorksheetEvent): Promise<void> {
  return eventLog.write(kidId, [event]);
}
