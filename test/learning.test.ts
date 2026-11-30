// learning.test.ts – Files that remember the learning: journal, events and worksheets.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-learning-"));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import("../src/main/storage.ts");
const learning = await import("../src/main/learning.ts");
const KID = "kim-learning";

test("the journal returns the last entries and skips broken lines", async () => {
  for (let i = 1; i <= 12; i++) await learning.appendJournal(KID, { kind: "talk", text: "note " + i });
  await fs.appendFile(path.join(storage.kidFolder(KID), "journal.jsonl"), "{broken\n");
  const last = await learning.readJournal(KID, 10);
  assert.equal(last.length, 10);
  assert.equal(last[0].text, "note 3");
  assert.equal(last[9].text, "note 12");
  assert.ok(last[0].at);
  assert.deepEqual(await learning.readJournal("nobody-here"), []);
});

test("events are taken once", async () => {
  await learning.pushEvent(KID, "Kid added an exam");
  await learning.pushEvent(KID, "Kid ticked off a step");
  const events = await learning.takeEvents(KID);
  assert.deepEqual(events.map((e) => e.text), ["Kid added an exam", "Kid ticked off a step"]);
  assert.deepEqual(await learning.takeEvents(KID), []);
});

test("worksheets are only read with a safe id", async () => {
  await assert.rejects(learning.readWorksheet(KID, "../x"));
  assert.equal(await learning.readWorksheet(KID, "ws-nothing"), null);
  const sheet = { id: "ws-1", code: "A7K", subject: "ma", title: "Blatt", test: false, tasks: [], created: "2026-11-30", status: "created" as const };
  await learning.writeWorksheet(KID, sheet);
  assert.equal((await learning.readWorksheet(KID, "ws-1"))?.code, "A7K");
});

test("new ids are unique even in the same millisecond", () => {
  const ids = new Set(Array.from({ length: 1000 }, () => learning.newId("g")));
  assert.equal(ids.size, 1000);
  assert.match([...ids][0], /^g-[a-z0-9-]+$/);
});
