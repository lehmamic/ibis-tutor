// goalDomain.test.ts – The rules of goals and plan steps, the events they raise, and the sentence Ibis reads for each.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KidError } from "../src/main/domain/KidError.ts";
import { RuleError } from "../src/main/domain/RuleError.ts";
import { Goal } from "../src/main/domain/goals/Goal.ts";
import { GoalBook } from "../src/main/domain/goals/GoalBook.ts";
import type { GoalEvent } from "../src/main/domain/goals/events.ts";
import type { GoalProps, PlanStepProps } from "../src/main/domain/goals/types.ts";
import { eventText } from "../src/main/infrastructure/events/eventText.ts";

const TODAY = "2026-12-07";
const goal = (over: Partial<GoalProps> = {}): GoalProps => ({ id: "g1", title: "Prüfung", subject: "fr", kind: "exam", targetDate: "2026-12-17", appointmentId: "a1", topics: [], status: "active", created: TODAY, ...over });
const step = (over: Partial<PlanStepProps> = {}): PlanStepProps => ({ id: "s1", goalId: "g1", subject: "fr", date: "2026-12-10", minutes: 15, kind: "practice", title: "Üben", focus: [], status: "open", ...over });
const book = (files: { goals?: GoalProps[]; plan?: PlanStepProps[]; appointments?: { id: string; type: "exam" | "homework"; subject: string; title: string; date: string }[] }) =>
  GoalBook.restore("kim", { goals: files.goals ?? [], plan: files.plan ?? [], appointments: files.appointments ?? [] });

test("a new exam needs a date in the future; a goal without a title gets one", () => {
  const base = { id: "g", title: "", subject: "fr", topics: [], topicIds: [], created: TODAY };
  assert.throws(() => Goal.create({ ...base, kind: "exam" }, TODAY), (e) => e instanceof KidError && /Datum in der Zukunft/.test(e.message));
  assert.throws(() => Goal.create({ ...base, kind: "exam", date: TODAY }, TODAY), KidError);
  assert.equal(Goal.create({ ...base, kind: "exam", date: "2026-12-08" }, TODAY).title, "Prüfung");
  const topic = Goal.create({ ...base, kind: "topic", topicIds: ["tp-1"] }, TODAY);
  assert.deepEqual([topic.title, topic.state.topicIds, topic.state.status], ["Thema", ["tp-1"], "active"]);
});

test("a goal's new date must exist and be in the future, and an exam keeps one", () => {
  const exam = Goal.restore(goal());
  assert.throws(() => exam.checkDate("12.12.2026", TODAY), /Dieses Datum gibt es nicht/);
  assert.throws(() => exam.checkDate(TODAY, TODAY), /in der Zukunft liegen/);
  assert.throws(() => exam.checkDate("", TODAY), /Prüfung braucht ein Datum/);
  Goal.restore(goal({ kind: "topic" })).checkDate("", TODAY);
});

test("a step opened again: a topic goal done by its steps opens again; a dropped goal and the time after an exam stay closed", () => {
  const done = Goal.restore(goal({ kind: "topic", status: "done", targetDate: undefined }));
  done.openStep("s1", "2026-12-10");
  assert.equal(done.status, "active");
  const dropped = Goal.restore(goal({ status: "dropped" }));
  assert.throws(() => dropped.openStep("s1", "2026-12-10"), (e) => e instanceof RuleError && /beendet/.test(e.forKid) && /is dropped/.test(e.message));
  const exam = Goal.restore(goal());
  assert.throws(() => exam.openStep("s1", "2026-12-17"), (e) => e instanceof RuleError && /nach der Prüfung/.test(e.forKid) && /on or after the exam date 2026-12-17/.test(e.message));
  exam.openStep("s1", "2026-12-16");
});

test("a step says what happened to it", () => {
  const b = book({ goals: [goal()], plan: [step(), step({ id: "s2" }), step({ id: "s3" }), step({ id: "s4", status: "done", doneAt: "x" })] });
  b.step("s1")!.update({ status: "done" }, "2026-12-07T10:00:00.000Z");
  b.step("s2")!.update({ date: "2026-12-11" }, "now");
  b.step("s3")!.update({ status: "skipped" }, "now");
  b.step("s4")!.update({ status: "open" }, "now");
  assert.equal(b.step("s1")!.state.doneAt, "2026-12-07T10:00:00.000Z");
  assert.equal(b.step("s4")!.state.doneAt, undefined);
  assert.deepEqual(b.takeEvents().map((e) => [(e as GoalEvent & { change: string }).change, (e as { date?: string }).date]), [
    ["ticked off", undefined], ["moved", "2026-12-11"], ["skipped", undefined], ["changed", undefined],
  ]);
  assert.deepEqual(b.takeEvents(), []);
});

test("changing a goal moves its appointment, aligns its open steps and removes the ones on or after the new date", () => {
  const b = book({
    goals: [goal({ topicIds: ["tp-1", "tp-2"] })],
    plan: [step({ topicId: "tp-1" }), step({ id: "s2", date: "2026-12-14", topicId: "tp-2" }), step({ id: "s3", date: "2026-12-15", status: "done" })],
    appointments: [{ id: "a1", type: "exam", subject: "fr", title: "Prüfung", date: "2026-12-17" }],
  });
  const g = b.goal("g1")!;
  b.changeGoal(g, { title: "Test", subject: "ma", topicIds: ["tp-2"], date: "2026-12-14" }, [], (goalNow, id) => (goalNow.topicIds ?? []).includes(id!) ? id : undefined);
  assert.deepEqual(b.appointment("a1"), { id: "a1", type: "exam", subject: "ma", title: "Test", date: "2026-12-14" });
  assert.deepEqual(b.steps.map((s) => [s.id, s.state.subject, s.topicId]), [["s1", "ma", undefined], ["s3", "fr", undefined]], "the done step stays as it was");
  const [event] = b.takeEvents() as GoalEvent[];
  assert.deepEqual(event, { type: "GoalChanged", goalId: "g1", before: { title: "Prüfung", date: "2026-12-17", topicIds: ["tp-1", "tp-2"] }, after: { title: "Test", date: "2026-12-14", topicIds: ["tp-2"] }, newTopics: [], removedSteps: 1 });
});

test("removing a goal drops it once, with its open steps and its exam", () => {
  const b = book({ goals: [goal()], plan: [step(), step({ id: "s2", status: "done" })], appointments: [{ id: "a1", type: "exam", subject: "fr", title: "Prüfung", date: "2026-12-17" }] });
  b.removeGoal("g1");
  b.removeGoal("g1");
  b.removeGoal("nope");
  assert.equal(b.goal("g1")!.status, "dropped");
  assert.deepEqual(b.steps.map((s) => s.id), ["s2"]);
  assert.deepEqual(b.appointments, []);
  assert.deepEqual(b.takeEvents().map((e) => e.type), ["GoalRemoved"]);
});

test("removing an exam goal keeps its appointment while another goal still uses it", () => {
  const b = book({ goals: [goal(), goal({ id: "g2" })], appointments: [{ id: "a1", type: "exam", subject: "fr", title: "Prüfung", date: "2026-12-17" }] });
  b.removeGoal("g1");
  assert.deepEqual(b.appointments.map((a) => a.id), ["a1"]);
  b.removeGoal("g2");
  assert.deepEqual(b.appointments, []);
});

test("a new plan replaces the open steps from today on and keeps the rest, sorted by date", () => {
  const b = book({ goals: [goal()], plan: [step({ date: "2026-12-12" }), step({ id: "old", date: "2026-12-01" }), step({ id: "done", date: "2026-12-09", status: "done" }), step({ id: "other", goalId: "g2", date: "2026-12-08" })] });
  b.replacePlan("g1", [step({ id: "new", date: "2026-12-11" })], TODAY);
  assert.deepEqual(b.steps.map((s) => s.id), ["old", "other", "done", "new"]);
});

test("a topic goal whose steps are all done is finished; an exam is not", () => {
  const b = book({ goals: [goal({ kind: "topic" }), goal({ id: "g2" })], plan: [step({ status: "done" }), step({ id: "s2", goalId: "g2", status: "done" })] });
  b.finishIfDone("g1");
  b.finishIfDone("g2");
  assert.deepEqual(b.goals.map((g) => g.status), ["done", "active"]);
});

test("deleting an appointment drops its goals and their open steps, or the homework's step", () => {
  const b = book({
    goals: [goal()],
    plan: [step(), step({ id: "hw-a2", goalId: undefined, kind: "homework" }), step({ id: "s3", status: "done" })],
    appointments: [{ id: "a1", type: "exam", subject: "fr", title: "Prüfung", date: "2026-12-17" }, { id: "a2", type: "homework", subject: "fr", title: "S. 31", date: "2026-12-11" }],
  });
  b.deleteAppointment("a1");
  b.deleteAppointment("a2");
  b.deleteAppointment("a2");
  assert.equal(b.goal("g1")!.status, "dropped");
  assert.deepEqual(b.steps.map((s) => s.id), ["s3"]);
  assert.deepEqual(b.takeEvents().map((e) => (e as GoalEvent & { kind: string }).kind), ["exam", "homework"]);
});

test("each event is the sentence Ibis read before the mediator, word for word", () => {
  const sentences: [GoalEvent, string][] = [
    [{ type: "GoalAdded", goalId: "g1", title: "Prüfung", date: "2026-12-17", newTopics: [{ id: "tp-1", name: "Unité 3" }], steps: 5 },
      'Kid added goal "Prüfung" (g1) for 2026-12-17 with the new topic(s) «Unité 3» (tp-1). A first plan with 5 steps was made by the fixed rule.'],
    [{ type: "GoalAdded", goalId: "g2", title: "Thema", newTopics: [], steps: 4 }, 'Kid added goal "Thema" (g2). A first plan with 4 steps was made by the fixed rule.'],
    [{ type: "GoalChanged", goalId: "g1", before: { title: "A", date: "2026-12-17", topicIds: ["tp-1", "tp-2"] }, after: { title: "B", date: undefined, topicIds: ["tp-2"] }, newTopics: [{ id: "tp-3", name: "Neu" }], removedSteps: 2 },
      'Kid changed goal "B" (g1): title "A" → "B", date 2026-12-17 → none, topicIds [tp-1, tp-2] → [tp-2], new topic(s) «Neu» (tp-3). 2 open steps on or after the new date were removed. Check the plan and re-plan if needed.'],
    [{ type: "GoalChanged", goalId: "g1", before: { title: "A", topicIds: [] }, after: { title: "A", topicIds: [] }, newTopics: [], removedSteps: 0 },
      'Kid changed goal "A" (g1). Check the plan and re-plan if needed.'],
    [{ type: "GoalRemoved", goalId: "g1", title: "A" }, 'Kid deleted goal "A" (g1). Its open steps are gone.'],
    [{ type: "PlanStepChanged", stepId: "s1", title: "Üben", change: "ticked off" }, 'Kid ticked off step "Üben" (s1).'],
    [{ type: "PlanStepChanged", stepId: "s1", title: "Üben", change: "moved", date: "2026-12-11" }, 'Kid moved to 2026-12-11 step "Üben" (s1).'],
    [{ type: "HomeworkAdded", appointmentId: "a2", title: "S. 31", date: "2026-12-11" }, 'Kid added homework "S. 31" for 2026-12-11.'],
    [{ type: "AppointmentDeleted", appointmentId: "a1", kind: "exam", title: "Prüfung", date: "2026-12-17" }, 'Kid deleted the exam "Prüfung" on 2026-12-17.'],
  ];
  for (const [event, sentence] of sentences) assert.equal(eventText(event), sentence);
  assert.equal(eventText({ type: "Unknown" }), undefined);
});
