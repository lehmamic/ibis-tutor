// talk.test.ts – Plays Claude in a talk episode: calls the ibis tools over HTTP like Claude Code does.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { addDays, today, toDate } from "../src/shared/dates.ts";

const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-talk-"));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import("../src/main/storage.ts");
const { IbisServer } = await import("../src/main/ibis/server.ts");
const { IbisHost } = await import("../src/main/ibis/host.ts");

const KID = "kim-talk";
await storage.writeKidFile(KID, "profile.json", { id: KID, nickname: "Kim", avatar: "🦉", age: 11, grade: "", goal: "", maxMinutes: 40, freeDays: [3, 6], stars: 0, streak: 0, lastDay: null, badges: [], created: "2026-01-01" });
await storage.writeKidFile(KID, "subjects.json", [{ id: "fr", name: "Französisch", color: "#1f4fd1", book: "", level: 2, stumblingBlocks: [], material: 0 }]);
await storage.writeKidFile(KID, "tasks.json", [{ id: "t-1", subject: "fr", topic: "Familie", level: 1, kind: "word", question: ["Bruder"], solutions: ["le frère"], explain: "", hint: "" }]);
await storage.writeKidFile(KID, "words.json", [{ id: "w-1", subject: "fr", question: "die Schwester", answer: "la sœur" }]);

const server = new IbisServer();
await server.start();
const pages: string[] = [];
const host = new IbisHost(KID, { start: () => ({ send() {}, stop() {} }), push() {}, openPage: (p, f) => pages.push(p + (f ? ":" + f : "")), server });
host.open("today");
const talk = (host as unknown as { talk: Parameters<typeof server.mcpConfig>[0] }).talk;
const { url, headers } = (server.mcpConfig(talk) as { mcpServers: { ibis: { url: string; headers: Record<string, string> } } }).mcpServers.ibis;
const client = new Client({ name: "test", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r = await client.callTool({ name, arguments: args }) as { isError?: boolean; content: { text: string }[] };
  return { error: !!r.isError, text: r.content[0].text, json: () => JSON.parse(r.content[0].text) };
};
const schoolDay = (from: number) => { let d = addDays(today(), from); while ([3, 6].includes(toDate(d).getDay())) d = addDays(d, 1); return d; };
const freeDay = () => { let d = addDays(today(), 1); while (toDate(d).getDay() !== 3) d = addDays(d, 1); return d; };

test("talk tools: goals, plan, steps", async () => {
  const names = (await client.listTools()).tools.map((t) => t.name).sort();
  for (const n of ["add_goal", "update_goal", "drop_goal", "get_overview", "list_due_words", "list_tasks", "note", "open_page", "plan_goal", "say", "start_practice", "update_step"]) assert.ok(names.includes(n), n);

  const added = await call("add_goal", { title: "Prüfung Unité 2", subject: "fr", kind: "exam", date: addDays(today(), 12) });
  assert.equal(added.error, false);
  const goalId = added.json().goal.id;
  const overview = (await call("get_overview")).json();
  assert.equal(overview.goals[0].id, goalId);
  assert.equal(overview.page, "today");

  const bad = await call("plan_goal", { goalId, steps: [{ date: freeDay(), minutes: 15, kind: "practice", title: "Üben" }] });
  assert.equal(bad.error, true);
  assert.match(bad.text, /free day/);
  const good = await call("plan_goal", { goalId, steps: [{ date: schoolDay(1), minutes: 15, kind: "flashcards", title: "Wörter", focus: ["Familie"] }, { date: schoolDay(4), minutes: 20, kind: "practiceTest", title: "Probeprüfung" }] });
  assert.equal(good.error, false);
  const stepId = good.json()[1].id;
  assert.equal((await call("update_step", { stepId, medium: "paper" })).json().medium, "paper");

  assert.equal((await call("list_tasks", { subjectId: "fr" })).json().tasks[0].id, "t-1");
  assert.equal((await call("list_due_words", { subjectId: "fr" })).json()[0].id, "w-1");
});

test("talk tools: say, note and pages are checked", async () => {
  assert.equal((await call("say", { text: "Wollen wir planen?", options: ["Zusammen planen", "Mach du"] })).error, false);
  assert.deepEqual(host.view().messages.at(-1)?.options, ["Zusammen planen", "Mach du"]);
  assert.equal((await call("say", { text: "x", options: ["1", "2", "3", "4", "5"] })).error, true);
  assert.equal((await call("open_page", { page: "secret" })).error, true);
  assert.equal((await call("open_page", { page: "plan", focus: "s-1" })).error, false);
  assert.deepEqual(pages, ["plan:s-1"]);
  assert.equal((await call("note", { text: "Prüfung geplant, Kim will Wörter zuerst." })).error, false);
  const journal = await fs.readFile(path.join(storage.kidFolder(KID), "journal.jsonl"), "utf8");
  assert.match(journal, /Wörter zuerst/);
});

test("start_practice hands the panel to the practice", async () => {
  assert.equal((await call("start_practice", { subjectId: "fr" })).error, false);
  assert.equal(host.view().owner, "practice");
  await client.close();
  host.close();
  server.stop();
});
