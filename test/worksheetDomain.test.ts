// worksheetDomain.test.ts – The rules of a worksheet (Worksheet, pickStep, freeCode), without files: the task
// limits, giving it back once, the check that fails or counts, clarifying an unsure item, and the step a free
// sheet does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KidError } from "../src/main/domain/KidError.ts";
import type { PlanStepProps } from "../src/main/domain/goals/types.ts";
import { pickStep, type StepCandidate } from "../src/main/domain/worksheets/pickStep.ts";
import { SHEET_TASKS, Worksheet, freeCode } from "../src/main/domain/worksheets/Worksheet.ts";
import type { WorksheetRecord } from "../src/main/domain/worksheets/types.ts";
import { MIN_SHEET_TASKS } from "../src/shared/views/topics.ts";
import { eventText } from "../src/main/infrastructure/events/eventText.ts";
import { sheetTask } from "./fakes/worksheets.ts";

const KID = "kim";
const record = (over: Partial<WorksheetRecord> = {}): Omit<WorksheetRecord, "status"> =>
  ({ id: "ws-1", code: "A2B", subject: "fr", title: "Blatt", test: false, tasks: [1, 2, 3, 4].map((i) => sheetTask(i)), created: "2026-12-07T10:00:00.000Z", ...over });

test("the task limits are the ones the pages use", () => {
  assert.equal(SHEET_TASKS.min, MIN_SHEET_TASKS);
});

test("a sheet has 4 to 20 tasks and tells Ibis it was made", () => {
  assert.throws(() => Worksheet.create(KID, record({ tasks: [sheetTask(1)] })), /4 to 20 tasks \(now 1\)/);
  assert.throws(() => Worksheet.create(KID, record({ tasks: Array.from({ length: 21 }, (_, i) => sheetTask(i)) })), /4 to 20/);
  const sheet = Worksheet.create(KID, record({ stepId: "s-1" }));
  assert.equal(sheet.state.status, "created");
  const events = sheet.takeEvents();
  assert.deepEqual(events, [{ type: "WorksheetMade", sheetId: "ws-1", code: "A2B", title: "Blatt", stepId: "s-1" }]);
  assert.ok(eventText(events[0]));
});

test("a code no other sheet has, without letters that look alike", () => {
  let n = 0;
  const seq = [0, 0, 0, 0.99, 0.99, 0.99];
  const code = freeCode(new Set(["AAA"]), () => seq[n++ % seq.length]);
  assert.equal(code, "999");
  assert.doesNotMatch(freeCode(new Set()), /[IO01]/);
});

test("a sheet is given back once; a checked one or one in the check is an error the kid sees", () => {
  const sheet = Worksheet.restore(KID, { ...record(), status: "created" });
  sheet.giveBack("ws-1-scan.jpg");
  assert.equal(sheet.state.status, "returned");
  assert.throws(() => sheet.giveBack("x.jpg"), (e: unknown) => e instanceof KidError && e.message === "Ibis prüft dieses Blatt gerade.");
  const checked = Worksheet.restore(KID, { ...record(), status: "checked" });
  assert.throws(() => checked.giveBack("x.jpg"), { message: "Dieses Blatt ist schon geprüft." });
});

test("a failed check lets the kid give the sheet back again; a checked sheet stays checked", () => {
  const sheet = Worksheet.restore(KID, { ...record(), status: "returned", scan: "ws-1-scan.jpg" });
  sheet.checkFailed("Das Foto ist unscharf.");
  assert.equal(sheet.state.status, "created");
  assert.equal(sheet.state.scan, undefined);
  const [event] = sheet.takeEvents();
  assert.equal(event.type, "WorksheetCheckFailed");
  assert.ok(eventText(event));
  const checked = Worksheet.restore(KID, { ...record(), status: "checked" });
  checked.checkFailed("x");
  assert.equal(checked.state.status, "checked");
  assert.deepEqual(checked.takeEvents(), []);
});

test("a checked sheet counts without the unsure items, and the kid clarifies one later", () => {
  const sheet = Worksheet.restore(KID, { ...record(), status: "returned" });
  const items = sheet.read({ code: "a2b", items: [{ n: 1, read: "mot1" }, { n: 2, read: "nein" }, { n: 3, read: "?", unsure: true }] });
  assert.deepEqual(items.map((i) => i.correct), [true, false, null, null]); // a number Claude did not report is unsure
  const session = sheet.session(items, "2026-12-07T10:00:00.000Z", "tp-a");
  assert.deepEqual([session.mode, session.total, session.correct, session.topicId], ["worksheet", 2, 1, "tp-a"]);
  const count = sheet.recordCheck(items, "s.json", { id: "s-1", title: "Üben" });
  assert.deepEqual(count, { right: 1, total: 2, unsure: [3, 4] });
  const [event] = sheet.takeEvents();
  assert.deepEqual(event, { type: "WorksheetChecked", sheetId: "ws-1", code: "A2B", right: 1, total: 2, unsure: [3, 4], step: { id: "s-1", title: "Üben" } });
  assert.ok(eventText(event));
  assert.deepEqual(sheet.clarify(3, true), { topic: "Familie", level: 1, correct: true, attempts: 1, tag: undefined, taskId: "t-3" });
  assert.throws(() => sheet.clarify(3, false), /Task 3 is not unsure/);
  assert.throws(() => Worksheet.restore(KID, { ...record(), status: "created" }).clarify(1, true), /unchecked/);
});

test("a free sheet does the open step with the narrowest scope that holds all its tasks, then the earliest", () => {
  const step = (id: string, over: Partial<PlanStepProps> = {}): PlanStepProps =>
    ({ id, goalId: "g-1", subject: "fr", date: "2026-12-10", minutes: 15, kind: "practice", title: id, focus: [], status: "open", ...over });
  const c = (s: PlanStepProps, scope: string[], holdsAll = true, oneTopicSheet = true): StepCandidate => ({ step: s, scope, holdsAll, oneTopicSheet });
  const sheet = { id: "ws-1", subject: "fr", test: false };
  const narrow = step("narrow", { date: "2026-12-20" }), wide = step("wide", { date: "2026-12-01" }), early = step("early", { date: "2026-12-05" });
  assert.equal(pickStep(sheet, [c(wide, ["a", "b"]), c(narrow, ["a"]), c(early, ["a"])], new Set())?.id, "early");
  assert.equal(pickStep(sheet, [c(wide, ["a", "b"]), c(narrow, ["a"])], new Set(["narrow"]))?.id, "wide", "a step with its own sheet is taken");
  assert.equal(pickStep(sheet, [c(narrow, ["a"], false)], new Set()), undefined, "a task outside the scope: no step");
  assert.equal(pickStep({ ...sheet, test: true }, [c(narrow, ["a"]), c(step("test", { kind: "practiceTest" }), ["a"])], new Set())?.id, "test");
  assert.equal(pickStep(sheet, [c(step("all"), [])], new Set()), undefined, "a one-topic sheet from a topic page does not do a whole-subject step");
  assert.equal(pickStep({ ...sheet, goalId: "g-1" }, [c(step("all"), [])], new Set())?.id, "all");
  assert.equal(pickStep(sheet, [c(step("done", { status: "done" }), ["a"]), c(step("ma", { subject: "ma" }), ["a"])], new Set()), undefined);
});
