// adults.test.ts – For adults (settings mode "adults") there are no approvals: material Claude read
// goes straight into practising. And deleting a profile keeps its folder in deleted/.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-adults-"));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
delete process.env.IBIS_TUTOR_MODEL;

// A fake "claude" program: it answers every job with the same material result, like Claude Code with --output-format json.
const bin = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-fake-claude-"));
const answer = { title: "Zehntel", subject: "ma", topics: ["Dezimalzahlen"], summary: "Stellenwerte", kind: "textbook", words: [{ question: "Zehntel", answer: "z" }], stumblingBlocks: [], goals: [],
  tasks: [{ topic: "Dezimalzahlen", level: 1, kind: "number", question: ["Wie viele Zehntel hat 0.4?"], solutions: ["4"], explain: "", hint: "" }] };
await fs.writeFile(path.join(bin, "claude"), `#!/bin/sh\necho "$@" > "${bin}/args"\ncat <<'JSON'\n${JSON.stringify({ result: JSON.stringify(answer) })}\nJSON\n`, { mode: 0o755 });
process.env.PATH = bin + path.delimiter + process.env.PATH;

const storage = await import("../src/main/storage.ts");
const settings = await import("../src/main/settings.ts");
const jobs = await import("../src/main/jobs.ts");

const KID = "sam-adults";
async function setUp() {
  await fs.rm(storage.kidFolder(KID), { recursive: true, force: true });
  await storage.writeKidFile(KID, "profile.json", { id: KID, nickname: "Sam", avatar: "🦉", age: 40, grade: "", goal: "", maxMinutes: 40, freeDays: [], stars: 0, streak: 0, lastDay: null, badges: [], created: "2026-01-01" });
  await storage.writeKidFile(KID, "subjects.json", [{ id: "ma", name: "Mathe", color: "#b86d22", book: "", level: 1, stumblingBlocks: [], material: 0 }]);
}
const until = async (check: () => Promise<boolean>) => { for (let i = 0; i < 100 && !(await check()); i++) await new Promise((r) => setTimeout(r, 20)); };

test("adults: material is approved by itself, with the model from the settings", async () => {
  await setUp();
  await settings.saveSettings({ mode: "adults", model: "opus" });
  const job = await jobs.addMaterialText(KID, "Dezimalzahlen: Zehntel und Hundertstel", () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === "approved");
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.status, "approved");
  assert.equal((await storage.readKidFile(KID, "tasks.json", [])).length, 1);
  assert.equal((await storage.readKidFile(KID, "words.json", [])).length, 1);
  assert.match(await fs.readFile(path.join(bin, "args"), "utf8"), /--model opus/);
});

test("kids: the same material waits for the parents", async () => {
  await setUp();
  await settings.saveSettings({ mode: "kids" });
  const job = await jobs.addMaterialText(KID, "Dezimalzahlen: Zehntel und Hundertstel", () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status !== "running");
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.status, "waiting");
  assert.equal((await storage.readKidFile(KID, "tasks.json", [])).length, 0);
});

test("deleting a profile moves its folder to deleted/", async () => {
  await setUp();
  const to = await storage.deleteKid(KID);
  assert.ok(to.startsWith(path.join(home, "deleted", KID + "-")));
  assert.ok((await storage.listKids()).every((k) => k.id !== KID));
  assert.equal(JSON.parse(await fs.readFile(path.join(to, "profile.json"), "utf8")).nickname, "Sam");
  await assert.rejects(storage.deleteKid(KID));
});

test("a profile deleted while Claude works stays deleted", async () => {
  await setUp();
  await jobs.addMaterialText(KID, "Dezimalzahlen: Zehntel und Hundertstel", () => {});
  await storage.deleteKid(KID);
  await until(async () => jobs.busyJobs() === 0);
  assert.equal(jobs.busyJobs(), 0);
  assert.equal(await fs.access(storage.kidFolder(KID)).then(() => true, () => false), false);
});

test("adults: material that still waits (from kids mode, or after a crash) is approved at the start", async () => {
  await setUp();
  await settings.saveSettings({ mode: "kids" });
  const job = await jobs.addMaterialText(KID, "Dezimalzahlen: Zehntel und Hundertstel", () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === "waiting");
  assert.equal(await jobs.approveWaiting(() => {}), 0, "kids: nothing happens");
  await settings.saveSettings({ mode: "adults" });
  assert.equal(await jobs.approveWaiting(() => {}), 1);
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.status, "approved");
  assert.equal((await storage.readKidFile(KID, "tasks.json", [])).length, 1);
});
