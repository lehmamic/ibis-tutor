// jobHandlers.test.ts – Deciding a job through the mediator (DecideJob for the parents, ApproveJob for adults), with
// in-memory repositories: who may decide, what an approval adds, which topic the job gets, what Ibis hears.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ApproveJobCommand } from "../src/main/application/jobs/commands/ApproveJob.ts";
import { DecideJobCommand } from "../src/main/application/jobs/commands/DecideJob.ts";
import { NEEDS_SUBJECT } from "../src/main/application/jobs/decide.ts";
import { PARENTS_NEEDED } from "../src/main/application/behaviors/AuthorizationBehavior.ts";
import { DEFAULT_TOPIC } from "../src/main/domain/topics/Topic.ts";
import { eventText } from "../src/main/infrastructure/events/eventText.ts";
import type { Job } from "../src/shared/views/material.ts";
import { TODAY } from "./fakes/goals.ts";
import { practiceMediator, waitingJob } from "./fakes/practice.ts";
import { topic } from "./fakes/topics.ts";

const KID = "kim";

function setUp(job: Partial<Job> = {}) {
  const w = practiceMediator();
  w.topics.topics.push(topic("tp-a"), topic("tp-b"), topic("tp-x", "fr", { fromMaterial: true }));
  w.goals.seed(KID, { goals: [{ id: "g-1", title: "Unité 2", subject: "fr", kind: "topic", topics: [], topicIds: ["tp-a"], status: "active", created: TODAY }] });
  w.jobs.files.set("job-1", waitingJob("job-1", job));
  w.actor.parentsOpen = true;
  const decide = (input: Record<string, unknown> = {}) => w.mediator.send(DecideJobCommand, { kidId: KID, jobId: "job-1", approve: true, ...input });
  return { ...w, decide, job: () => w.jobs.files.get("job-1")! };
}

test("only the parents decide", async () => {
  const w = setUp();
  w.actor.parentsOpen = false;
  await assert.rejects(w.decide(), new RegExp(PARENTS_NEEDED));
  assert.equal(w.job().status, "waiting");
  w.actor.actor = "ibis";
  w.actor.parentsOpen = true;
  await assert.rejects(w.decide(), new RegExp(PARENTS_NEEDED));
});

test("a job id that is no job id fails, a job that is not there decides nothing", async () => {
  const w = setUp();
  await assert.rejects(w.decide({ jobId: "../profile" }), /job id/);
  assert.equal(await w.decide({ jobId: "job-9" }), false);
});

test("approved: words and tasks go into practising once, and Ibis hears what can be practised", async () => {
  const w = setUp({ topicId: "tp-a" });
  assert.equal(await w.decide(), true);
  assert.equal(await w.decide(), false); // decided already
  assert.deepEqual(w.jobContent.added, ["job-1"]);
  assert.deepEqual([w.job().status, w.job().topicId], ["approved", "tp-a"]);
  assert.deepEqual(w.raised().map(eventText), ['The parents approved material "Unité 2" (Französisch): 1 tasks and 1 words can be practised now.']);
});

test("without a topic the job gets the one it suggested, else the default topic", async () => {
  const named = setUp({ suggestedTopic: "Familie" });
  await named.decide();
  const made = named.topics.topics.find((t) => t.id === named.job().topicId);
  assert.deepEqual([made?.name, made?.subject, named.job().suggestedTopic], ["Familie", "fr", undefined]);

  const plain = setUp();
  await plain.decide();
  assert.equal(plain.topics.topics.find((t) => t.id === plain.job().topicId)?.name, DEFAULT_TOPIC);
});

test("a closed topic is current again when new material comes", async () => {
  const w = setUp({ topicId: "tp-b" });
  w.topics.topics.find((t) => t.id === "tp-b")!.status = "done";
  await w.decide();
  assert.equal(w.topics.topics.find((t) => t.id === "tp-b")?.status, "active");
});

test("material without a subject needs a name for a new one", async () => {
  const w = setUp({ subjectId: "", subject: "", suggestedSubject: "Musik" });
  await assert.rejects(w.decide(), new RegExp(NEEDS_SUBJECT));
  assert.equal(w.job().status, "waiting");
  await w.decide({ newSubject: { name: "Musik", color: "#123456" } });
  assert.deepEqual([w.job().subjectId, w.job().subject, w.job().status], ["musik", "Musik", "approved"]);
});

test("material for a goal whose topics it does not fit: Ibis asks the kid", async () => {
  const w = setUp({ topicId: "tp-b", goalId: "g-1" });
  await w.decide();
  assert.equal(w.raised().length, 2);
  assert.match(eventText(w.raised()[1])!, /^Ask the kid whether goal g-1 should practise topic tp-b \("tp-b"\) too/);
  const fits = setUp({ topicId: "tp-a", goalId: "g-1" });
  await fits.decide();
  assert.equal(fits.raised().length, 1);
});

test("rejected: nothing is added, and a topic only this material made goes away", async () => {
  const w = setUp({ topicId: "tp-x" });
  assert.equal(await w.decide({ approve: false }), true);
  assert.equal(w.job().status, "rejected");
  assert.deepEqual(w.jobContent.added, []);
  assert.ok(!w.topics.topics.some((t) => t.id === "tp-x"));
  const kept = setUp({ topicId: "tp-a" });
  await kept.decide({ approve: false });
  assert.ok(kept.topics.topics.some((t) => t.id === "tp-a"));
});

test("adults approve their own material, by itself: only in the adults mode and only for their profile", async () => {
  const w = setUp({ subjectId: "", subject: "", suggestedSubject: "Geschichte" });
  w.actor.actor = "app";
  const approve = () => w.mediator.send(ApproveJobCommand, { kidId: KID, jobId: "job-1" });
  assert.equal(await approve(), false);
  w.mode.adults = true;
  w.mode.adultProfile = "someone-else";
  assert.equal(await approve(), false);
  assert.equal(w.job().status, "waiting");
  w.mode.adultProfile = KID;
  assert.equal(await approve(), true);
  assert.deepEqual([w.job().status, w.job().subject], ["approved", "Geschichte"]);
  assert.match(eventText(w.raised()[0])!, /^The learner approved material/);
});

test("a returned worksheet is never approved by itself", async () => {
  const w = setUp({ kind: "worksheet-check" });
  w.actor.actor = "app";
  w.mode.adults = true;
  w.mode.adultProfile = KID;
  assert.equal(await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId: "job-1" }), false);
});

test("approval writes the topic first: when the topics fail to save, the job still waits and nothing was added", async () => {
  const w = setUp({ suggestedTopic: "Familie" });
  const commit = w.topics.commit.bind(w.topics);
  w.topics.commit = async () => { throw new Error("disk full"); };
  await assert.rejects(w.decide(), /disk full/);
  assert.equal(w.job().status, "waiting");
  assert.deepEqual(w.jobContent.added, []);
  assert.ok(!w.topics.topics.some((t) => t.name === "Familie"));

  w.topics.commit = commit;
  assert.equal(await w.decide(), true);
  assert.deepEqual(w.jobContent.added, ["job-1"]);
  assert.equal(w.topics.topics.filter((t) => t.name === "Familie").length, 1);
  assert.equal(w.topics.topics.find((t) => t.id === w.job().topicId)?.name, "Familie");
});
