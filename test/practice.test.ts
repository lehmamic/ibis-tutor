// tutor.test.ts – Plays Claude: talks to the ibis MCP server over HTTP like Claude Code does,
// and checks that every tool changes what the kid sees, and that answers are checked by the app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Task, TutorView } from "../src/shared/types.ts";

const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-tutor-"));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import("../src/main/storage.ts");
const { PracticeEpisode } = await import("../src/main/ibis/practice.ts");
const { IbisServer } = await import("../src/main/ibis/server.ts");

const KID = "kim-test";
const task = (id: string, over: Partial<Task>): Task => ({ id, subject: "fr", topic: "Familie", level: 1, kind: "word", question: ["Was heisst ", { big: "Bruder" }, "?"], solutions: ["le frère"], explain: "le frère", hint: "le …", ...over });

async function setUp() {
  await storage.writeKidFile(KID, "profile.json", { id: KID, nickname: "Kim", avatar: "🦉", age: 11, grade: "5. Klasse", goal: "", maxMinutes: 20, freeDays: [], stars: 0, streak: 0, lastDay: null, badges: [], created: "2026-01-01" });
  await storage.writeKidFile(KID, "subjects.json", [{ id: "fr", name: "Französisch", color: "#1f4fd1", book: "", level: 2, stumblingBlocks: ["Akzente"], material: 1 }]);
  await storage.writeKidFile(KID, "tasks.json", [
    task("t-1", {}),
    task("t-2", { kind: "choice", topic: "mon, ma, mes", question: ["Voici ___ cousins."], choices: ["mon", "ma", "mes"], solutions: ["mes"] }),
  ]);
  await storage.writeKidFile(KID, "words.json", [{ id: "w-1", subject: "fr", question: "die Schwester", answer: "la sœur" }]);
}

async function connect(server: InstanceType<typeof IbisServer>, session: InstanceType<typeof PracticeEpisode>) {
  const config = server.mcpConfig(session) as { mcpServers: { ibis: { url: string; headers: Record<string, string> } } };
  const { url, headers } = config.mcpServers.ibis;
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args }) as { isError?: boolean; content: { text: string }[] };
    return { error: !!r.isError, text: r.content[0].text };
  };
  return { client, call };
}

test("Claude leads a session through the ibis tools", async () => {
  await setUp();
  const views: TutorView[] = [];
  const toClaude: string[] = [];
  const said: string[] = [];
  let finished = "";
  const session = new PracticeEpisode(KID, "fr", { onView: (v) => views.push(v), onSay: (t) => said.push(t), onFinished: (s, right, total) => { finished = `${s} ${right}/${total}`; } });
  session.connect({ send: (t) => toClaude.push(t), stop: () => {} });
  const server = new IbisServer();
  await server.start();
  server.add(session);
  const { client, call } = await connect(server, session);
  const last = async () => session.view();

  const names = (await client.listTools()).tools.map((t) => t.name);
  assert.deepEqual(names.sort(), ["choose_subject", "finish_session", "get_learner", "list_due_words", "list_tasks", "say", "show_solution", "show_task", "show_variant"]);

  const learner = JSON.parse((await call("get_learner")).text);
  assert.equal(learner.kid.nickname, "Kim");
  assert.equal(learner.subjects[0].dueWords, 1);

  assert.equal(JSON.parse((await call("list_tasks")).text).tasks.length, 2);

  // show a task: the kid sees the question, but not the solution
  const shown = JSON.parse((await call("show_task", { taskId: "t-1" })).text);
  assert.deepEqual(shown.solutions, ["le frère"]); // Claude gets the solution …
  let view = await last();
  assert.equal(view.task?.state, "ask");
  assert.equal(view.task?.solution, undefined);     // … the screen does not
  assert.ok(!JSON.stringify(view).includes("le frère"));

  await call("say", { text: "Los geht's!" });
  assert.equal(said.at(-1), "Los geht's!");

  // the kid answers: the app checks it and tells Claude
  session.turnEnded(true);
  await session.act({ type: "answer", text: "le frére" });
  view = await last();
  assert.equal(view.task?.state, "retry");
  assert.match(toClaude.at(-1)!, /wrong \(mistake: Akzent/);
  session.turnEnded(true);
  await session.act({ type: "answer", text: "le frère" });
  view = await last();
  assert.equal(view.task?.state, "right");
  assert.equal(view.task?.solution, "le frère");
  assert.equal(view.stars, 8); // right on the second try

  // a variant must keep the kind, and for choice the right answer must be a choice
  const bad = await call("show_variant", { baseTaskId: "t-2", question: ["Voici ___ sœur."], choices: ["mon", "mes"], solutions: ["ma"], hint: "", explain: "" });
  assert.equal(bad.error, true);
  const unknown = await call("show_variant", { baseTaskId: "nope", question: ["x"], solutions: ["y"], hint: "", explain: "" });
  assert.equal(unknown.error, true);
  const good = await call("show_variant", { baseTaskId: "t-2", question: ["Voici ___ sœur."], choices: ["mon", "ma", "mes"], solutions: ["ma"], hint: "la → ma", explain: "sœur ist weiblich." });
  assert.equal(good.error, false);
  session.turnEnded(true);
  await session.act({ type: "answer", text: "ma" });
  assert.equal((await last()).results.join(), "false,true");

  // a flashcard
  await call("show_task", { wordId: "w-1" });
  await call("show_solution");
  assert.equal((await last()).task?.state, "shown");

  const done = await call("finish_session", { summary: "Gut geübt.", level: 5 });
  assert.equal(done.error, false);
  view = await last();
  assert.equal(view.status, "done");
  assert.equal(finished, "Gut geübt. 1/2");

  // saved like a normal session, the level moves at most one step
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.mode, "tutor");
  assert.equal(saved.total, 2); // the flashcard was never answered, so it does not count
  assert.equal(saved.tasks[1].taskId, "t-2"); // a variant counts for its base task
  assert.equal((await storage.readKidFile(KID, "subjects.json", []))[0].level, 3);
  assert.equal((await storage.readKidFile(KID, "profile.json", null as never)).stars, 23);

  await client.close();
  server.stop();
});

test("the MCP server only answers with the right token", async () => {
  const server = new IbisServer();
  await server.start();
  const session = new PracticeEpisode(KID, "fr", { onView: () => {}, onSay: () => {}, onFinished: () => {} });
  server.add(session);
  const config = server.mcpConfig(session) as { mcpServers: { ibis: { url: string } } };
  const res = await fetch(config.mcpServers.ibis.url, { method: "POST", headers: { Authorization: "Bearer wrong", "Content-Type": "application/json" }, body: "{}" });
  assert.equal(res.status, 401);
  server.stop();
});

test("without Claude, stopping still saves what was done", async () => {
  await setUp();
  const session = new PracticeEpisode(KID, "fr", { onView: () => {}, onSay: () => {}, onFinished: () => {} });
  await session.showTask({ taskId: "t-1" });
  await session.act({ type: "answer", text: "le frère" });
  session.exited("Claude Code ist nicht installiert.");
  assert.equal((await session.view()).status, "failed");
  await session.act({ type: "stop" });
  assert.equal((await session.view()).status, "done");
});
