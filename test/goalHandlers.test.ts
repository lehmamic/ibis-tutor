// goalHandlers.test.ts – The goal use cases through the mediator, against in-memory repositories and a fixed day.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Actor } from "../src/main/application/abstractions/ICurrentActor.ts";
import { createMediator, register } from "../src/main/application/behaviors/createMediator.ts";
import { standardBehaviors } from "../src/main/application/behaviors/index.ts";
import { AddAppointmentCommand, AddAppointmentCommandHandler } from "../src/main/application/goals/commands/AddAppointment.ts";
import { AddGoalCommand, AddGoalCommandHandler } from "../src/main/application/goals/commands/AddGoal.ts";
import { DeleteAppointmentCommand, DeleteAppointmentCommandHandler } from "../src/main/application/goals/commands/DeleteAppointment.ts";
import { PlanGoalCommand, PlanGoalCommandHandler } from "../src/main/application/goals/commands/PlanGoal.ts";
import { RemoveGoalCommand, RemoveGoalCommandHandler } from "../src/main/application/goals/commands/RemoveGoal.ts";
import { UpdateGoalCommand, UpdateGoalCommandHandler } from "../src/main/application/goals/commands/UpdateGoal.ts";
import { UpdatePlanStepCommand, UpdatePlanStepCommandHandler } from "../src/main/application/goals/commands/UpdatePlanStep.ts";
import { GetPlanQuery, GetPlanQueryHandler } from "../src/main/application/goals/queries/GetPlan.ts";
import { GetTodayQuery, GetTodayQueryHandler } from "../src/main/application/goals/queries/GetToday.ts";
import { KidError } from "../src/main/domain/KidError.ts";
import type { GoalEvent } from "../src/main/domain/goals/events.ts";
import { FakeLocks, RecordingEventLog, TODAY, goalDeps } from "./fakes/goals.ts";

const KID = "kim";

function setUp(options: Parameters<typeof goalDeps>[0] = {}) {
  const world = goalDeps(options);
  const events = new RecordingEventLog();
  const { deps } = world;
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
    standardBehaviors({ logger: { debug: () => {}, error: () => {} }, actor: world.actor, folder: { missing: false, moving: false }, locks: new FakeLocks(), participants: [world.topics, world.goals], events }),
  );
  const as = (actor: Actor) => {
    world.actor.actor = actor;
    return mediator;
  };
  const told = () => events.written.flatMap((w) => w.events as GoalEvent[]);
  const files = () => world.goals.of(KID);
  return { ...world, as, told, files };
}

const topic = (id: string, subject = "fr", extra = {}) => ({ id, subject, name: id, status: "active" as const, created: TODAY, ...extra });

test("an exam needs a date in the future; it gets an appointment, a first plan and one event for the kid", async () => {
  const w = setUp();
  await assert.rejects(w.as("kid").send(AddGoalCommand, { kidId: KID, title: "X", subject: "fr", kind: "exam" }), /Datum in der Zukunft/);
  await assert.rejects(w.as("kid").send(AddGoalCommand, { kidId: KID, title: "X", subject: "de", kind: "topic" }), /Fach gibt es nicht/);
  const { goal, steps } = await w.as("kid").send(AddGoalCommand, { kidId: KID, title: "Prüfung Unité 2", subject: "fr", kind: "exam", date: "2026-12-17" });
  assert.equal(w.files().appointments[0].id, goal.appointmentId);
  assert.ok(steps.length >= 3);
  assert.deepEqual(w.files().plan.map((s) => s.id), steps.map((s) => s.id));
  assert.deepEqual(w.told().map((e) => e.type), ["GoalAdded"]);
  // a second goal for the same exam shares the appointment; Ibis adding a goal is no news for Ibis
  const second = await w.as("ibis").send(AddGoalCommand, { kidId: KID, title: "Wörter", subject: "fr", kind: "exam", date: "2026-12-17" });
  assert.equal(second.goal.appointmentId, goal.appointmentId);
  assert.equal(w.files().appointments.length, 1);
  assert.equal(w.told().length, 1);
});

test("only the kid makes new topics from typed names; a topic of another subject is refused in each one's language", async () => {
  const w = setUp();
  w.topics.topics.push(topic("tp-1"), topic("tp-m", "ma"));
  await assert.rejects(w.as("kid").send(AddGoalCommand, { kidId: KID, title: "X", subject: "fr", kind: "topic", topicIds: ["tp-m"] }), (e) => e instanceof KidError && /gibt es nicht mehr/.test(e.message));
  await assert.rejects(w.as("ibis").send(AddGoalCommand, { kidId: KID, title: "X", subject: "fr", kind: "topic", topicIds: ["tp-m"] }), (e) => !(e instanceof KidError) && /Unknown topic tp-m for subject fr/.test((e as Error).message));
  // a goal that fails makes no topic
  await assert.rejects(w.as("kid").send(AddGoalCommand, { kidId: KID, title: "X", subject: "fr", kind: "exam", newTopics: ["Neu"] }), /Datum/);
  assert.equal(w.topics.made, 0);
  const { goal } = await w.as("kid").send(AddGoalCommand, { kidId: KID, title: "T", subject: "fr", kind: "topic", topicIds: ["tp-1"], newTopics: ["Neu", "neu", " "] });
  assert.deepEqual(goal.topicIds, ["tp-1", "tp-new-1"]);
  assert.deepEqual((w.told()[0] as GoalEvent & { newTopics: unknown }).newTopics, [{ id: "tp-new-1", name: "Neu" }]);
  const byIbis = await w.as("ibis").send(AddGoalCommand, { kidId: KID, title: "Y", subject: "fr", kind: "topic", newTopics: ["Erfunden"] });
  assert.equal(byIbis.goal.topicIds, undefined);
  assert.equal(w.topics.made, 1);
});

test("changing an exam moves the appointment, removes the open steps after the new date and tells Ibis", async () => {
  const w = setUp();
  const { goal } = await w.as("kid").send(AddGoalCommand, { kidId: KID, title: "Prüfung", subject: "fr", kind: "exam", date: "2026-12-18" });
  const changed = await w.as("kid").send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, title: "Prüfung 3", date: "2026-12-15", topics: ["Familie", ""] });
  assert.deepEqual([changed.title, changed.targetDate, changed.topics], ["Prüfung 3", "2026-12-15", ["Familie"]]);
  assert.deepEqual([w.files().appointments[0].title, w.files().appointments[0].date], ["Prüfung 3", "2026-12-15"]);
  assert.ok(w.files().plan.every((s) => s.date < "2026-12-15"));
  const event = w.told().at(-1)! as GoalEvent & { removedSteps: number };
  assert.equal(event.type, "GoalChanged");
  assert.ok(event.removedSteps > 0);
  await assert.rejects(w.as("kid").send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, date: "2026-12-01" }), /Zukunft/);
  await assert.rejects(w.as("kid").send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, subject: "nope" }), /Fach gibt es nicht/);
  await assert.rejects(w.as("kid").send(UpdateGoalCommand, { kidId: KID, goalId: "g-gone", title: "x" }), /Lernziel gibt es nicht mehr/);
});

test("another subject takes the goal's topics away and its open steps follow", async () => {
  const w = setUp();
  w.topics.topics.push(topic("tp-1"), topic("tp-2"), topic("tp-m", "ma"));
  const { goal } = await w.as("kid").send(AddGoalCommand, { kidId: KID, title: "T", subject: "fr", kind: "topic", topicIds: ["tp-1", "tp-2"] });
  assert.ok(w.files().plan.some((s) => s.topicId));
  const moved = await w.as("kid").send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, subject: "ma" });
  assert.equal(moved.topicIds, undefined);
  assert.ok(w.files().plan.every((s) => s.subject === "ma" && !s.topicId));
});

test("removing a goal twice is fine, and only the first time is news", async () => {
  const w = setUp();
  const { goal } = await w.as("kid").send(AddGoalCommand, { kidId: KID, title: "P", subject: "fr", kind: "exam", date: "2026-12-17" });
  await w.as("kid").send(RemoveGoalCommand, { kidId: KID, goalId: goal.id });
  await w.as("kid").send(RemoveGoalCommand, { kidId: KID, goalId: goal.id });
  assert.deepEqual([w.files().goals[0].status, w.files().plan.length, w.files().appointments.length], ["dropped", 0, 0]);
  assert.deepEqual(w.told().map((e) => e.type), ["GoalAdded", "GoalRemoved"]);
});

test("Ibis' plan follows the rules and the goal's topics, and keeps done steps", async () => {
  const w = setUp();
  w.topics.topics.push(topic("tp-1"), topic("tp-2"));
  const { goal, steps } = await w.as("ibis").send(AddGoalCommand, { kidId: KID, title: "P", subject: "fr", kind: "exam", date: "2026-12-17", topicIds: ["tp-1"] });
  await w.as("app").send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, status: "done", result: { right: 4, total: 5 } });
  const plan = (s: { date: string; minutes: number; kind: string; title: string; focus?: string[]; topicId?: string }[]) => w.as("ibis").send(PlanGoalCommand, { kidId: KID, goalId: goal.id, steps: s });
  await assert.rejects(plan([{ date: "2026-12-09", minutes: 15, kind: "practice", title: "Üben" }]), /free day/);
  await assert.rejects(plan([{ date: "2026-12-10", minutes: 15, kind: "practice", title: "Üben", topicId: "tp-2" }]), /topicIds are \[tp-1\]/);
  await assert.rejects(plan([{ date: "2026-12-17", minutes: 15, kind: "practice", title: "Üben" }]), /not before the exam/);
  const fresh = await plan([{ date: "2026-12-10", minutes: 20, kind: "nonsense", title: "", focus: ["Familie"], topicId: "tp-1" }]);
  assert.deepEqual([fresh[0].kind, fresh[0].title, fresh[0].topicId], ["practice", "Üben", "tp-1"]);
  const mine = w.files().plan.filter((s) => s.goalId === goal.id);
  assert.equal(mine.length, 2);
  assert.ok(mine.some((s) => s.status === "done" && s.result?.right === 4 && s.doneAt));
});

test("moving a step: the kid reads why not in German, Ibis the rules in English", async () => {
  const w = setUp();
  const { steps } = await w.as("kid").send(AddGoalCommand, { kidId: KID, title: "T", subject: "fr", kind: "topic" });
  await assert.rejects(w.as("kid").send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, date: "2026-12-09" }), (e) => e instanceof KidError && /An diesem Tag geht das nicht/.test(e.message));
  await assert.rejects(w.as("ibis").send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, date: "2026-12-09" }), /2026-12-09 is a free day/);
  const moved = await w.as("kid").send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, date: "2026-12-14", status: "bogus" });
  assert.deepEqual([moved.date, moved.status], ["2026-12-14", "open"]);
  assert.deepEqual(w.told().at(-1), { type: "PlanStepChanged", stepId: steps[0].id, title: steps[0].title, change: "moved", date: "2026-12-14" });
  await assert.rejects(w.as("kid").send(UpdatePlanStepCommand, { kidId: KID, stepId: "s-gone", status: "done" }), /Schritt gibt es nicht mehr/);
});

test("ticking off every step finishes a topic goal; opening one again opens it, but not a dropped goal", async () => {
  const w = setUp();
  const { goal, steps } = await w.as("kid").send(AddGoalCommand, { kidId: KID, title: "T", subject: "fr", kind: "topic" });
  for (const s of steps) await w.as("kid").send(UpdatePlanStepCommand, { kidId: KID, stepId: s.id, status: "done" });
  assert.equal(w.files().goals[0].status, "done");
  await w.as("kid").send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, status: "open" });
  assert.equal(w.files().goals[0].status, "active");
  await w.as("kid").send(RemoveGoalCommand, { kidId: KID, goalId: goal.id });
  await assert.rejects(w.as("kid").send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[1].id, status: "open" }), /beendet/);
  await assert.rejects(w.as("ibis").send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[1].id, status: "open" }), /is dropped: its steps cannot be opened again/);
});

test("a step opened again takes its goal's topic as it is now", async () => {
  const w = setUp();
  w.topics.topics.push(topic("tp-a"), topic("tp-b"));
  const { goal, steps } = await w.as("kid").send(AddGoalCommand, { kidId: KID, title: "T", subject: "fr", kind: "topic", topicIds: ["tp-a", "tp-b"] });
  const first = steps.find((s) => s.topicId === "tp-a")!;
  await w.as("kid").send(UpdatePlanStepCommand, { kidId: KID, stepId: first.id, status: "done" });
  await w.as("kid").send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, topicIds: ["tp-b"] });
  const opened = await w.as("kid").send(UpdatePlanStepCommand, { kidId: KID, stepId: first.id, status: "open" });
  assert.equal(opened.topicId, undefined);
});

test("homework entered by hand gets a step the day before; deleting it removes both and tells Ibis", async () => {
  const w = setUp();
  await assert.rejects(w.as("kid").send(AddAppointmentCommand, { kidId: KID, type: "homework", subject: "fr", title: "S. 31", date: "morgen" }), /Datum gibt es nicht/);
  const a = await w.as("kid").send(AddAppointmentCommand, { kidId: KID, type: "homework", subject: "fr", title: "", date: "2026-12-11", minutes: 200 });
  assert.deepEqual([a.title, a.minutes], ["Hausaufgabe", 60]);
  assert.deepEqual(w.files().plan.map((s) => [s.id, s.date]), [["hw-" + a.id, "2026-12-10"]]);
  await w.as("kid").send(DeleteAppointmentCommand, { kidId: KID, appointmentId: a.id });
  assert.deepEqual([w.files().plan.length, w.files().appointments.length], [0, 0]);
  assert.deepEqual(w.told().map((e) => e.type), ["HomeworkAdded", "AppointmentDeleted"]);
});

test("an exam entered as an appointment becomes a goal; deleting it drops the goal", async () => {
  const w = setUp();
  const a = await w.as("kid").send(AddAppointmentCommand, { kidId: KID, type: "exam", subject: "fr", title: "Test", date: "2026-12-17" });
  assert.equal(w.files().goals[0].appointmentId, a.id);
  await w.as("kid").send(DeleteAppointmentCommand, { kidId: KID, appointmentId: a.id });
  assert.equal(w.files().goals[0].status, "dropped");
  assert.equal(w.files().plan.filter((s) => s.status === "open").length, 0);
});

test("a command writes only the files it changed", async () => {
  const w = setUp();
  const { steps } = await w.as("kid").send(AddGoalCommand, { kidId: KID, title: "T", subject: "fr", kind: "topic" });
  assert.deepEqual(w.goals.writes.splice(0), ["goals", "plan"]);
  await w.as("kid").send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, medium: "paper" });
  assert.deepEqual(w.goals.writes.splice(0), ["plan"]);
  await w.as("kid").send(RemoveGoalCommand, { kidId: KID, goalId: "g-gone" });
  assert.deepEqual(w.goals.writes, []);
});

test("GetPlan shows active goals with progress and the next steps; GetToday today's open steps", async () => {
  const w = setUp({ settings: { dayLimits: { "2026-12-01": 10, "2026-12-14": 20 } } });
  w.topics.topics.push(topic("tp-old", "fr", { mergedInto: "tp-1" }), topic("tp-1"));
  w.goals.seed(KID, {
    goals: [
      { id: "g1", title: "P", subject: "fr", kind: "topic", topics: ["Familie"], topicIds: ["tp-old"], status: "active", created: TODAY },
      { id: "g2", title: "Alt", subject: "fr", kind: "topic", topics: [], status: "dropped", created: TODAY },
    ],
    plan: [
      { id: "s1", goalId: "g1", subject: "fr", date: TODAY, minutes: 10, kind: "practice", title: "Heute", focus: [], topicId: "tp-old", status: "open" },
      { id: "s2", goalId: "g1", subject: "fr", date: "2026-12-01", minutes: 10, kind: "practice", title: "Verpasst", focus: [], status: "open" },
      { id: "s3", goalId: "g1", subject: "fr", date: "2026-12-02", minutes: 10, kind: "practice", title: "Gemacht", focus: [], status: "done", result: { right: 3, total: 4 } },
    ],
  });
  const plan = await w.as("ibis").send(GetPlanQuery, { kidId: KID });
  assert.equal(plan.goals.length, 1);
  const [g] = plan.goals;
  assert.deepEqual([g.topicIds, g.progress, g.lastResults], [["tp-1"], { done: 1, total: 3 }, [{ title: "Gemacht", right: 3, total: 4 }]]);
  assert.deepEqual([g.next.map((s) => s.id), g.missed.map((s) => s.id)], [["s1"], ["s2"]]);
  assert.deepEqual(plan.dayTimes, { "2026-12-14": 20 });
  assert.deepEqual(plan.today, [{ id: "s1", date: TODAY, kind: "practice", title: "Heute", minutes: 10, focus: [], topicId: "tp-1" }]);
  assert.deepEqual(await w.as("kid").send(GetTodayQuery, { kidId: KID }), plan.today);
});
