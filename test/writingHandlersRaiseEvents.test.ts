// writingHandlersRaiseEvents.test.ts – Every command tells what it changed (ADR-003): each command under
// application/*/commands runs once on a happy path and raises at least one domain event. A new command without a
// case here fails the test, so nothing the kid does by hand stays hidden from Ibis. The steps inside a running
// practice (SILENT) only change the practice: Ibis hears about it when it ends (FinishPractice, PracticeFinished).
// ADR-005 records this exception to ADR-003.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { AnyRequestType } from "../src/main/application/abstractions/Mediator.ts";
import { createMediator, register } from "../src/main/application/behaviors/createMediator.ts";
import { standardBehaviors } from "../src/main/application/behaviors/index.ts";
import { AddAppointmentCommand, AddAppointmentCommandHandler } from "../src/main/application/goals/commands/AddAppointment.ts";
import { AddGoalCommand, AddGoalCommandHandler } from "../src/main/application/goals/commands/AddGoal.ts";
import { DeleteAppointmentCommand, DeleteAppointmentCommandHandler } from "../src/main/application/goals/commands/DeleteAppointment.ts";
import { PlanGoalCommand, PlanGoalCommandHandler } from "../src/main/application/goals/commands/PlanGoal.ts";
import { RemoveGoalCommand, RemoveGoalCommandHandler } from "../src/main/application/goals/commands/RemoveGoal.ts";
import { UpdateGoalCommand, UpdateGoalCommandHandler } from "../src/main/application/goals/commands/UpdateGoal.ts";
import { UpdatePlanStepCommand, UpdatePlanStepCommandHandler } from "../src/main/application/goals/commands/UpdatePlanStep.ts";
import { AddTopicCommand, AddTopicCommandHandler } from "../src/main/application/topics/commands/AddTopic.ts";
import { MergeTopicsCommand, MergeTopicsCommandHandler } from "../src/main/application/topics/commands/MergeTopics.ts";
import { MoveMaterialCommand, MoveMaterialCommandHandler } from "../src/main/application/topics/commands/MoveMaterial.ts";
import { RenameTopicCommand, RenameTopicCommandHandler } from "../src/main/application/topics/commands/RenameTopic.ts";
import { SetTopicStatusCommand, SetTopicStatusCommandHandler } from "../src/main/application/topics/commands/SetTopicStatus.ts";
import { ApproveJobCommand, ApproveJobCommandHandler } from "../src/main/application/jobs/commands/ApproveJob.ts";
import { DecideJobCommand, DecideJobCommandHandler } from "../src/main/application/jobs/commands/DecideJob.ts";
import { FinishPracticeCommand, FinishPracticeCommandHandler } from "../src/main/application/practice/commands/FinishPractice.ts";
import { NextTaskCommand, NextTaskCommandHandler } from "../src/main/application/practice/commands/NextTask.ts";
import { StartPracticeCommand, StartPracticeCommandHandler } from "../src/main/application/practice/commands/StartPractice.ts";
import { SubmitAnswerCommand, SubmitAnswerCommandHandler } from "../src/main/application/practice/commands/SubmitAnswer.ts";
import type { Mediator } from "../src/main/application/abstractions/Mediator.ts";
import { eventText } from "../src/main/infrastructure/events/eventText.ts";
import { addDays } from "../src/shared/contracts/dates.ts";
import { findUseCases } from "./architecture/conventions.ts";
import { FakeLocks, RecordingEventLog, TODAY } from "./fakes/goals.ts";
import { practiceWorld, waitingJob } from "./fakes/practice.ts";
import { addMaterial, topic } from "./fakes/topics.ts";

const KID = "kim";
const APPLICATION = path.resolve(import.meta.dirname, "..", "src", "main", "application");

function world() {
  const w = practiceWorld();
  const events = new RecordingEventLog();
  const mediator = createMediator(
    [
      register(AddGoalCommand, new AddGoalCommandHandler(w.deps)),
      register(UpdateGoalCommand, new UpdateGoalCommandHandler(w.deps)),
      register(RemoveGoalCommand, new RemoveGoalCommandHandler(w.deps)),
      register(PlanGoalCommand, new PlanGoalCommandHandler(w.deps)),
      register(UpdatePlanStepCommand, new UpdatePlanStepCommandHandler(w.deps)),
      register(AddAppointmentCommand, new AddAppointmentCommandHandler(w.deps)),
      register(DeleteAppointmentCommand, new DeleteAppointmentCommandHandler(w.deps)),
      register(AddTopicCommand, new AddTopicCommandHandler(w.topicDeps)),
      register(RenameTopicCommand, new RenameTopicCommandHandler(w.topicDeps)),
      register(SetTopicStatusCommand, new SetTopicStatusCommandHandler(w.topicDeps)),
      register(MergeTopicsCommand, new MergeTopicsCommandHandler(w.topicDeps)),
      register(MoveMaterialCommand, new MoveMaterialCommandHandler(w.topicDeps)),
      register(StartPracticeCommand, new StartPracticeCommandHandler(w.practiceDeps)),
      register(SubmitAnswerCommand, new SubmitAnswerCommandHandler(w.practiceDeps)),
      register(NextTaskCommand, new NextTaskCommandHandler(w.practiceDeps)),
      register(FinishPracticeCommand, new FinishPracticeCommandHandler(w.practiceDeps)),
      register(DecideJobCommand, new DecideJobCommandHandler(w.jobDeps)),
      register(ApproveJobCommand, new ApproveJobCommandHandler(w.jobDeps)),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [w.topics, w.goals, w.progress, w.jobs, w.practices],
      events,
      reactions: w.reactions,
    }),
  );
  w.topics.topics.push(topic("tp-a"), topic("tp-b"));
  addMaterial(w.content, "m-1", "fr", "tp-a");
  w.goals.seed(KID, {
    goals: [{ id: "g-1", title: "Unité 2", subject: "fr", kind: "topic", topics: [], topicIds: ["tp-a"], status: "active", created: TODAY }],
    plan: [{ id: "s-1", goalId: "g-1", subject: "fr", date: addDays(TODAY, 1), minutes: 15, kind: "practice", title: "Üben", focus: [], status: "open" }],
    appointments: [{ id: "a-1", type: "homework", subject: "fr", title: "Heft", date: addDays(TODAY, 2) }],
  });
  w.record.content = { subjects: [{ id: "fr", name: "Französisch", level: 1 }], words: [], cards: {},
    tasks: [{ id: "t-1", subject: "fr", topic: "Familie", level: 1, kind: "word", question: ["die Mutter"], solutions: ["la mère"], explain: "", hint: "", topicId: "tp-a" }] };
  w.jobs.files.set("job-1", waitingJob("job-1"));
  return { mediator, events, w };
}

type World = ReturnType<typeof world>;

// What must be there before the command runs (its events are not counted).
const SETUP: Record<string, (w: World) => Promise<unknown> | void> = {
  "practice/FinishPractice": async ({ mediator }: { mediator: Mediator }) => {
    await mediator.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed" });
    await mediator.send(SubmitAnswerCommand, { kidId: KID, text: "la mère" });
  },
  "jobs/DecideJob": ({ w }) => { w.actor.parentsOpen = true; },
  "jobs/ApproveJob": ({ w }) => { w.mode.adults = true; w.mode.adultProfile = KID; },
};

// Steps inside a running practice: no event of their own.
const SILENT = new Set(["practice/StartPractice", "practice/SubmitAnswer", "practice/NextTask"]);

// One happy path per command, by "<aggregate>/<name>".
const CASES: Record<string, Record<string, unknown>> = {
  "goals/AddAppointment": { type: "homework", subject: "fr", title: "Heft", date: addDays(TODAY, 3) },
  "goals/AddGoal": { title: "Wörter", subject: "fr", kind: "topic", topicIds: ["tp-b"] },
  "goals/DeleteAppointment": { appointmentId: "a-1" },
  "goals/PlanGoal": { goalId: "g-1", steps: [{ date: addDays(TODAY, 1), minutes: 15, kind: "practice", title: "Üben" }] },
  "goals/RemoveGoal": { goalId: "g-1" },
  "goals/UpdateGoal": { goalId: "g-1", title: "Unité 3" },
  "goals/UpdatePlanStep": { stepId: "s-1", status: "done" },
  "topics/AddTopic": { subjectId: "fr", name: "Unité 3" },
  "topics/MergeTopics": { topicId: "tp-a", intoId: "tp-b" },
  "topics/MoveMaterial": { materialId: "m-1", topicId: "tp-b" },
  "topics/RenameTopic": { topicId: "tp-a", name: "Unité 1" },
  "topics/SetTopicStatus": { topicId: "tp-a", status: "done" },
  "practice/FinishPractice": {},
  "jobs/DecideJob": { jobId: "job-1", approve: true },
  "jobs/ApproveJob": { jobId: "job-1" },
};

const commands = findUseCases(APPLICATION).filter((u) => u.kind === "command");

test("the table has a case for every command and no case for a command that is gone", () => {
  const found = commands.map((c) => `${c.aggregate}/${c.name}`).sort();
  assert.deepEqual([...Object.keys(CASES), ...SILENT].sort(), found);
});

test("the silent steps of a practice raise no event", async () => {
  const { mediator, events } = world();
  const view = await mediator.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed" });
  assert.ok(view?.task);
  await mediator.send(SubmitAnswerCommand, { kidId: KID, text: "la mère" });
  assert.deepEqual(events.written.flatMap((w) => w.events), []);
});

for (const command of commands) {
  const key = `${command.aggregate}/${command.name}`;
  if (SILENT.has(key)) continue;
  test(`${key} raises a domain event with a sentence for Ibis`, async () => {
    const input = CASES[key];
    assert.ok(input, `no case for ${key} in writingHandlersRaiseEvents.test.ts`);
    const module = (await import(pathToFileURL(command.file!).href)) as Record<string, AnyRequestType>;
    const made = world();
    const { mediator, events } = made;
    await SETUP[key]?.(made);
    events.written.length = 0;
    await mediator.send(module[`${command.name}Command`], { kidId: KID, ...input });
    const raised = events.written.flatMap((w) => w.events);
    assert.ok(raised.length > 0, `${key} raised no event`);
    for (const e of raised) assert.ok(eventText(e), `no sentence for ${e.type}`);
  });
}
