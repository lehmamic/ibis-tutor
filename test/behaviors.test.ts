// behaviors.test.ts – Each behavior of the mediator on its own (ADR-002).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { defineCommand, defineQuery, type AnyRequestType } from "../src/main/application/abstractions/Mediator.ts";
import type { IUnitOfWorkParticipant } from "../src/main/application/abstractions/IUnitOfWork.ts";
import { AuthorizationBehavior, PARENTS_NEEDED } from "../src/main/application/behaviors/AuthorizationBehavior.ts";
import { DataFolderBehavior, FOLDER_MISSING, FOLDER_MOVING } from "../src/main/application/behaviors/DataFolderBehavior.ts";
import { RequestLoggingBehavior } from "../src/main/application/behaviors/RequestLoggingBehavior.ts";
import { MAX_HANDLER_ROUNDS, UnitOfWorkBehavior } from "../src/main/application/behaviors/UnitOfWorkBehavior.ts";
import type { IDomainEventHandler } from "../src/main/application/abstractions/IDomainEventHandler.ts";
import { ValidationBehavior } from "../src/main/application/behaviors/ValidationBehavior.ts";
import { kidId, text } from "../src/main/application/schemas.ts";
import { KidError } from "../src/main/domain/KidError.ts";
import { RuleError } from "../src/main/domain/RuleError.ts";
import type { ILockManager } from "../src/main/application/abstractions/ILockManager.ts";
import { FakeActor, FakeLocks, RecordingEventLog } from "./fakes/goals.ts";

process.env.IBIS_HOME = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-behaviors-")); // before storage.ts is loaded
const storage = await import("../src/main/infrastructure/persistence/storage.ts");
const { StorageLockManager } = await import("../src/main/infrastructure/persistence/StorageLockManager.ts");

const Change = defineCommand()("Change", z.object({ kidId, title: text(5) }));
const Look = defineQuery<string>()("Look", z.object({ kidId }));
const ForParents = defineCommand()("ForParents", z.object({}), { access: "parents" });
const WithTopics = defineCommand()("WithTopics", z.object({ kidId }), { contentLock: () => true });
const Settings = defineCommand()("Settings", z.object({}), { folder: "none" });
const Rename = defineCommand()("Rename", z.object({ age: z.number().optional() }), { access: (input) => (input.age !== undefined ? "parents" : undefined) });
const FirstPassword = defineCommand()("FirstPassword", z.object({}), { access: async (_input, context) => ((await context.hasPassword()) ? "parents" : undefined) });
const Drive = defineCommand()("Drive", z.object({ kidId }), { unitOfWork: false });

const done = async (input: unknown) => input;
const fail = (error: unknown) => async () => { throw error; };

// ---------- RequestLogging ----------
function logging(actor: FakeActor) {
  const logged: string[] = [];
  const behavior = new RequestLoggingBehavior({ debug: (m) => logged.push("debug " + m), error: (m) => logged.push("error " + m) }, actor);
  return { behavior, logged };
}

test("RequestLogging logs a bug of the program, not a message for the kid, and passes both on", async () => {
  const actor = new FakeActor();
  const { behavior, logged } = logging(actor);
  const bug = new Error("boom");
  await assert.rejects(behavior.handle(Change, {}, fail(bug)), (e) => e === bug);
  await assert.rejects(behavior.handle(Change, {}, fail(new KidError("Nein."))), /Nein\./);
  assert.equal(logged.filter((l) => l.startsWith("error")).length, 1);
  assert.match(logged.find((l) => l.startsWith("error"))!, /\[Change\] by kid failed/);
  assert.equal(await behavior.handle(Change, 7, done), 7);
  assert.match(logged.at(-1)!, /^debug \[Change\] by kid in \d+ ms$/);
});

test("RequestLogging turns a broken rule into German for the kid and the app, and into English for Ibis", async () => {
  const actor = new FakeActor();
  const { behavior, logged } = logging(actor);
  const rule = new RuleError("Geht nicht.", "Not allowed.");
  for (const who of ["kid", "app"] as const) {
    actor.actor = who;
    await assert.rejects(behavior.handle(Change, {}, fail(rule)), (e) => e instanceof KidError && e.message === "Geht nicht.");
  }
  actor.actor = "ibis";
  await assert.rejects(behavior.handle(Change, {}, fail(rule)), (e) => !(e instanceof KidError) && (e as Error).message === "Not allowed.");
  await assert.rejects(behavior.handle(Change, {}, fail(new Error("Unknown topic x."))), /Unknown topic/);
  assert.equal(logged.filter((l) => l.startsWith("error")).length, 0, "Ibis' wrong calls go back to Claude, they are no bugs");
});

// ---------- DataFolder ----------
test("DataFolder: a missing folder blocks everything, a move blocks only changes", async () => {
  const folder = { missing: true, moving: false };
  const behavior = new DataFolderBehavior(folder);
  await assert.rejects(behavior.handle(Look, {}, done), (e) => e instanceof KidError && e.message === FOLDER_MISSING);
  await assert.rejects(behavior.handle(Change, {}, done), new RegExp(FOLDER_MISSING));
  folder.missing = false;
  folder.moving = true;
  await assert.rejects(behavior.handle(Change, {}, done), (e) => e instanceof KidError && e.message === FOLDER_MOVING);
  assert.equal(await behavior.handle(Look, "read", done), "read");
  folder.moving = false;
  assert.equal(await behavior.handle(Change, "write", done), "write");
});

test("DataFolder: a request that does not touch the folder runs while it is missing or moving", async () => {
  const folder = { missing: true, moving: false };
  const behavior = new DataFolderBehavior(folder);
  assert.equal(await behavior.handle(Settings, "missing", done), "missing");
  folder.missing = false;
  folder.moving = true;
  assert.equal(await behavior.handle(Settings, "moving", done), "moving");
});

// ---------- Validation ----------
test("Validation hands the handler only the parsed input: clipped, without unknown fields", async () => {
  const behavior = new ValidationBehavior();
  assert.deepEqual(await behavior.handle(Change, { kidId: "kim", title: "  Brüche ", extra: 1 }, done), { kidId: "kim", title: "Brüch" });
});

test("Validation refuses a broken kid id with an English message Claude can read", async () => {
  const behavior = new ValidationBehavior();
  let reached = false;
  await assert.rejects(
    behavior.handle(Change, { kidId: "../etc", title: "x" }, async () => { reached = true; }),
    (e) => !(e instanceof KidError) && /^Invalid input for Change: kidId: a kid id has/.test((e as Error).message),
  );
  assert.equal(reached, false);
});

// ---------- Authorization ----------
test("Authorization: a parents' request needs the open lock, keeps it open, and never runs for Ibis or the app", async () => {
  const actor = new FakeActor();
  const behavior = new AuthorizationBehavior(actor);
  await assert.rejects(behavior.handle(ForParents, {}, done), (e) => e instanceof KidError && e.message === PARENTS_NEEDED);
  actor.parentsOpen = true;
  assert.equal(await behavior.handle(ForParents, "ok", done), "ok");
  assert.equal(actor.touched, 1);
  for (const who of ["ibis", "app"] as const) {
    actor.actor = who;
    await assert.rejects(behavior.handle(ForParents, {}, done), new RegExp(PARENTS_NEEDED));
  }
  actor.parentsOpen = false;
  for (const who of ["kid", "ibis", "app"] as const) {
    actor.actor = who;
    assert.equal(await behavior.handle(Change, who, done), who, "other requests run for everyone");
  }
});

test("Authorization: a rule may ask for the parents only for some inputs", async () => {
  const actor = new FakeActor();
  const behavior = new AuthorizationBehavior(actor);
  assert.deepEqual(await behavior.handle(Rename, {}, done), {});
  await assert.rejects(behavior.handle(Rename, { age: 12 }, done), new RegExp(PARENTS_NEEDED));
  actor.parentsOpen = true;
  assert.deepEqual(await behavior.handle(Rename, { age: 12 }, done), { age: 12 });
  assert.equal(actor.touched, 1);
});

test("Authorization: a rule may ask the context, e.g. open until the first password", async () => {
  const actor = new FakeActor();
  let password = false;
  const behavior = new AuthorizationBehavior(actor, { hasPassword: async () => password, isFirstStart: async () => !password, updateReady: () => false });
  assert.equal(await behavior.handle(FirstPassword, "first", done), "first");
  password = true;
  await assert.rejects(behavior.handle(FirstPassword, {}, done), new RegExp(PARENTS_NEEDED));
  actor.parentsOpen = true;
  assert.equal(await behavior.handle(FirstPassword, "again", done), "again");
});

test("Authorization without a context treats a conditional rule strictly", async () => {
  const behavior = new AuthorizationBehavior(new FakeActor());
  await assert.rejects(behavior.handle(FirstPassword, {}, done), new RegExp(PARENTS_NEEDED));
});

// ---------- UnitOfWork ----------
const silentLogger = { debug: () => {}, error: () => {} };

class RecordingParticipant implements IUnitOfWorkParticipant {
  readonly order: string[];
  events: { type: string }[] = [{ type: "Happened" }];

  constructor(order: string[]) {
    this.order = order;
  }

  begin(kidId: string) {
    this.order.push("begin " + kidId);
  }

  pendingEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }

  async commit(kidId: string) {
    this.order.push("save " + kidId);
  }

  end(kidId: string) {
    this.order.push("end " + kidId);
  }
}

function unitOfWork<L extends ILockManager = FakeLocks>(locks: L = new FakeLocks() as unknown as L) {
  const order: string[] = [];
  const actor = new FakeActor();
  const log = new RecordingEventLog(order);
  const participant = new RecordingParticipant(order);
  return { behavior: new UnitOfWorkBehavior(locks, [participant], log, actor, silentLogger), order, actor, log, participant, locks };
}

const step = (order: string[], name: string, ms = 0) => async (input: unknown) => {
  order.push(name + " start");
  await new Promise((r) => setTimeout(r, ms));
  order.push(name + " end");
  return input;
};

test("UnitOfWork saves after the handler and only then writes the events", async () => {
  const { behavior, order, log } = unitOfWork();
  await behavior.handle(Change, { kidId: "kim" }, step(order, "handler"));
  assert.deepEqual(order, ["begin kim", "handler start", "handler end", "save kim", "events", "end kim"]);
  assert.deepEqual(log.written, [{ kidId: "kim", events: [{ type: "Happened" }] }]);
});

test("UnitOfWork: a failed command saves nothing and tells nothing", async () => {
  const { behavior, order, log } = unitOfWork();
  await assert.rejects(behavior.handle(Change, { kidId: "kim" }, fail(new KidError("Nein."))), /Nein/);
  assert.deepEqual(order, ["begin kim", "end kim"]);
  assert.deepEqual(log.written, []);
});

test("UnitOfWork: Ibis' own changes are saved but are no news for Ibis", async () => {
  const { behavior, order, log, actor } = unitOfWork();
  actor.actor = "ibis";
  await behavior.handle(Change, { kidId: "kim" }, done);
  assert.deepEqual(order, ["begin kim", "save kim", "end kim"]);
  assert.deepEqual(log.written, []);
});

test("UnitOfWork: commands of one kid run one after the other, two kids at the same time; queries take no lock", async () => {
  const { behavior, order, locks } = unitOfWork();
  await Promise.all([
    behavior.handle(Change, { kidId: "kim" }, step(order, "kim-1", 20)),
    behavior.handle(Change, { kidId: "kim" }, step(order, "kim-2")),
    behavior.handle(Change, { kidId: "noa" }, step(order, "noa", 5)),
  ]);
  const at = (name: string) => order.indexOf(name);
  assert.ok(at("kim-1 end") < at("kim-2 start"), "the second command of a kid waits for the first");
  assert.ok(at("noa end") < at("kim-1 end"), "another kid does not wait");
  const taken = locks.taken.length;
  await behavior.handle(Look, { kidId: "kim" }, done);
  assert.equal(locks.taken.length, taken);
});

test("UnitOfWork: a request that only drives Ibis takes no lock, and a command sent inside it still locks", async () => {
  const { behavior, order, locks } = unitOfWork();
  await behavior.handle(Drive, { kidId: "kim" }, async () => {
    assert.equal(locks.taken.length, 0, "no lock while Ibis works");
    return behavior.handle(Change, { kidId: "kim" }, step(order, "inner"));
  });
  assert.equal(locks.taken.length, 1, "the inner command takes its lock");
  assert.ok(order.includes("save kim"), "the inner command saves");
});

test("UnitOfWork takes the content lock before the plan lock when the command makes topics", async () => {
  const { behavior, locks } = unitOfWork();
  await behavior.handle(WithTopics, { kidId: "kim" }, done);
  assert.deepEqual(locks.taken, ["kim/content", "kim/plan"]);
});

test("UnitOfWork waits for old code that holds the plan lock of storage.ts by hand", async () => {
  const { behavior, order } = unitOfWork(new StorageLockManager());
  const legacy = storage.locked(storage.planLock("kim-legacy"), () => step(order, "legacy", 20)(undefined));
  await Promise.all([legacy, behavior.handle(Change, { kidId: "kim-legacy" }, step(order, "command"))]);
  assert.ok(order.indexOf("legacy end") < order.indexOf("command start"));
});

test("UnitOfWork with storage locks: content before plan, as storage.ts requires", async () => {
  const { behavior, order } = unitOfWork(new StorageLockManager());
  const content = storage.locked(storage.practiceLock("kim-order"), () => step(order, "content", 20)(undefined));
  await Promise.all([content, behavior.handle(WithTopics as AnyRequestType, { kidId: "kim-order" }, step(order, "command"))]);
  assert.ok(order.indexOf("content end") < order.indexOf("command start"));
});

// ---------- UnitOfWork: domain event handlers ----------
// A participant whose handler raises events on demand; an event handler may raise more through it.
class RaisingParticipant extends RecordingParticipant {
  raise(type: string) {
    this.events.push({ type });
  }
}

function withEventHandlers(eventHandlers: IDomainEventHandler[], participant = new RaisingParticipant([])) {
  participant.events = [];
  const log = new RecordingEventLog(participant.order);
  const errors: string[] = [];
  const logger = { debug: () => {}, error: (m: string) => errors.push(m) };
  const behavior = new UnitOfWorkBehavior(new FakeLocks(), [participant], log, new FakeActor(), logger, eventHandlers);
  return { behavior, participant, log, errors, order: participant.order };
}

test("UnitOfWork runs the event handlers of each event before it saves, and writes their events too", async () => {
  const participant = new RaisingParticipant([]);
  const followed: string[] = [];
  const { behavior, order, log } = withEventHandlers(
    [
      { type: "TopicMerged", handle: async () => { followed.push("goals"); participant.order.push("handle"); participant.raise("GoalsFollowed"); } },
      { type: "Other", handle: async () => { followed.push("never"); } },
    ],
    participant,
  );
  await behavior.handle(Change, { kidId: "kim" }, async (input) => { participant.raise("TopicMerged"); return input; });
  assert.deepEqual(followed, ["goals"]);
  assert.deepEqual(order, ["begin kim", "handle", "save kim", "events", "end kim"]);
  assert.deepEqual(log.written[0].events.map((e) => e.type), ["TopicMerged", "GoalsFollowed"]);
});

test("UnitOfWork: an event handler that throws saves nothing and tells nothing", async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, order, log } = withEventHandlers([{ type: "TopicMerged", handle: async () => { throw new Error("boom"); } }], participant);
  await assert.rejects(behavior.handle(Change, { kidId: "kim" }, async (input) => { participant.raise("TopicMerged"); return input; }), /boom/);
  assert.deepEqual(order, ["begin kim", "end kim"]);
  assert.deepEqual(log.written, []);
});

test("UnitOfWork stops event handlers that raise events again and again", async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, log } = withEventHandlers([{ type: "Ping", handle: async () => participant.raise("Ping") }], participant);
  await assert.rejects(behavior.handle(Change, { kidId: "kim" }, async (input) => { participant.raise("Ping"); return input; }), new RegExp(`after ${MAX_HANDLER_ROUNDS} rounds`));
  assert.deepEqual(log.written, []);
});

test("UnitOfWork runs after-commit event handlers after the save and before the events", async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, order, log } = withEventHandlers(
    [
      { type: "TopicMerged", afterCommit: true, handle: async () => { participant.order.push("content"); } },
      { type: "TopicMerged", handle: async () => { participant.order.push("goals"); } },
    ],
    participant,
  );
  await behavior.handle(Change, { kidId: "kim" }, async (input) => { participant.raise("TopicMerged"); return input; });
  assert.deepEqual(order, ["begin kim", "goals", "save kim", "content", "events", "end kim"]);
  assert.deepEqual(log.written[0].events.map((e) => e.type), ["TopicMerged"]);
});

test("UnitOfWork: when an event handler before the save throws, after-commit event handlers never run", async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, order, log } = withEventHandlers(
    [
      { type: "TopicMerged", afterCommit: true, handle: async () => { participant.order.push("content"); } },
      { type: "TopicMerged", handle: async () => { throw new Error("boom"); } },
    ],
    participant,
  );
  await assert.rejects(behavior.handle(Change, { kidId: "kim" }, async (input) => { participant.raise("TopicMerged"); return input; }), /boom/);
  assert.deepEqual(order, ["begin kim", "end kim"]);
  assert.deepEqual(log.written, []);
});

test("UnitOfWork: an after-commit event handler that throws is logged, the others run and the events are written", async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, order, log, errors } = withEventHandlers(
    [
      { type: "TopicMerged", afterCommit: true, handle: async () => { throw new Error("boom"); } },
      { type: "TopicMerged", afterCommit: true, handle: async () => { participant.order.push("content"); } },
    ],
    participant,
  );
  const result = await behavior.handle(Change, { kidId: "kim" }, async (input) => { participant.raise("TopicMerged"); return "done"; });
  assert.equal(result, "done");
  assert.deepEqual(order, ["begin kim", "save kim", "content", "events", "end kim"]);
  assert.deepEqual(log.written[0].events.map((e) => e.type), ["TopicMerged"]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /TopicMerged/);
});

test("UnitOfWork: an after-commit event handler must not raise events", async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, log } = withEventHandlers([{ type: "TopicMerged", afterCommit: true, handle: async () => participant.raise("Sneaky") }], participant);
  await assert.rejects(behavior.handle(Change, { kidId: "kim" }, async (input) => { participant.raise("TopicMerged"); return input; }), /after-commit event handler raised/);
  assert.deepEqual(log.written, []);
});
