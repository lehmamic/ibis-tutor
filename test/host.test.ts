// host.test.ts – The Ibis panel and its conversations, with a fake Claude (no Claude Code needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { ConversationJob } from "../src/main/claude.ts";
import type { IbisView } from "../src/shared/types.ts";

const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-host-"));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import("../src/main/storage.ts");
const learning = await import("../src/main/learning.ts");
const { IbisHost } = await import("../src/main/ibis/host.ts");

const KID = "kim-host";
await storage.writeKidFile(KID, "profile.json", { id: KID, nickname: "Kim", avatar: "🦉", age: 11, grade: "", goal: "", maxMinutes: 40, freeDays: [], stars: 0, streak: 0, lastDay: null, badges: [], created: "2026-01-01" });
await storage.writeKidFile(KID, "subjects.json", [{ id: "fr", name: "Französisch", color: "#1f4fd1", book: "", level: 2, stumblingBlocks: [], material: 0 }]);

// A fake Claude: remembers what it was told, and the test decides when a turn ends.
type Fake = { job: ConversationJob; sent: string[]; stopped: boolean };
function setUp() {
  const fakes: Fake[] = [];
  const views: IbisView[] = [];
  const pages: string[] = [];
  const server = { add() {}, remove() {}, mcpConfig: () => ({}) };
  const host = new IbisHost(KID, {
    start: (job) => { const f: Fake = { job, sent: [], stopped: false }; fakes.push(f); return { send: (t) => f.sent.push(t), stop: () => { f.stopped = true; } }; },
    push: (v) => views.push(v),
    openPage: (p) => pages.push(p),
    server,
  });
  return { host, fakes, views, pages, last: () => host.view() };
}

test("opening the app starts a talk episode that greets with the companion skill", () => {
  const { host, fakes, last } = setUp();
  host.open("plan");
  assert.equal(fakes.length, 1);
  assert.match(fakes[0].sent[0], /ibis:companion/);
  assert.match(fakes[0].sent[0], /page: plan/);
  assert.equal(fakes[0].job.allowed.includes("mcp__ibis"), true);
  assert.equal(last().owner, "talk");
  assert.equal(last().status, "starting");
  host.open("plan"); // a second open does not greet again
  assert.equal(fakes.length, 1);
  host.close();
});

test("a new app start begins with an empty panel, even when the last start had messages", async () => {
  const first = setUp();
  first.host.open("today");
  first.host.kidSays("Hallo Ibis", "today");
  assert.equal(first.last().messages.length, 1);
  first.host.close();
  await assert.rejects(fs.access(path.join(storage.kidFolder(KID), "ibis-chat.json"))); // the chat is not saved
  const second = setUp(); // the app started again: a new host
  assert.deepEqual(second.last().messages, []);
  second.host.open("today");
  assert.match(second.fakes[0].sent[0], /ibis:companion/); // it greets again
  second.host.close();
});

test("when the app quits during a talk, Ibis writes its note first", async () => {
  const { host, fakes } = setUp();
  host.open("today");
  const f = fakes[0];
  f.job.onTurnEnd(true);
  assert.equal(host.needsNote, false); // only the greeting: nothing to note
  host.kidSays("Was ist heute dran?", "today");
  f.job.onTurnEnd(true);
  assert.equal(host.needsNote, true);
  const closed = host.closeWithNote(1000);
  await new Promise((r) => setTimeout(r, 10));
  assert.match(f.sent.at(-1)!, /Write your note/);
  assert.equal(f.stopped, false);
  f.job.onTurnEnd(true);
  await closed;
  assert.equal(f.stopped, true);
});

test("quitting while a talk is still ending (a practice started) waits for its note too", async () => {
  const { host, fakes } = setUp();
  host.open("today");
  const talk = fakes[0];
  talk.job.onTurnEnd(true);
  host.kidSays("Ich will üben", "today");
  talk.job.onTurnEnd(true);
  await host.startPractice({ subjectId: "fr" }); // the talk ends in the background
  await new Promise((r) => setTimeout(r, 10));
  assert.match(talk.sent.at(-1)!, /Write your note/);
  assert.equal(host.needsNote, true);
  const closed = host.closeWithNote(1000);
  talk.job.onTurnEnd(true);
  await closed;
  assert.equal(talk.stopped, true);
  assert.equal(fakes.every((f) => f.stopped), true); // practice and prewarmed talk stop as well
});

test("quitting while Claude is still answering: the note gets the time that is left, and nothing new starts", async () => {
  const { host, fakes, last } = setUp();
  host.open("today");
  const f = fakes[0];
  f.job.onTurnEnd(true);
  host.kidSays("Erklär mir das", "today"); // Claude is busy with this turn when the app quits
  const closed = host.closeWithNote(1000);
  await new Promise((r) => setTimeout(r, 20));
  assert.doesNotMatch(f.sent.at(-1)!, /Write your note/);
  f.job.onTurnEnd(true); // the answer ends …
  await new Promise((r) => setTimeout(r, 10));
  assert.match(f.sent.at(-1)!, /Write your note/); // … then the note is asked for
  host.kidSays("Noch etwas", "today"); // the app is closing: no new talk, the kid sees the app closes
  host.open("today");
  assert.match(last().messages.at(-1)!.text, /beendet/);
  assert.equal(fakes.length, 1);
  f.job.onTurnEnd(true);
  await closed;
  assert.equal(f.stopped, true);
});

test("quitting with a kid message still waiting: the note goes with it and is not cut off", async () => {
  const { host, fakes } = setUp();
  host.open("today");
  const f = fakes[0];
  f.job.onTurnEnd(true);
  host.kidSays("Erste Frage", "today");  // turn A runs
  host.kidSays("Zweite Frage", "today"); // B waits behind it
  const closed = host.closeWithNote(1000);
  f.job.onTurnEnd(true);                 // A ends: B and the note request go together
  await new Promise((r) => setTimeout(r, 10));
  assert.match(f.sent.at(-1)!, /Zweite Frage[\s\S]*Write your note/);
  assert.equal(f.stopped, false);        // still waiting for that turn
  f.job.onTurnEnd(true);
  await closed;
  assert.equal(f.stopped, true);
});

test("while the app closes, no practice starts and the kid hears that the app closes", async () => {
  const { host, fakes, last } = setUp();
  host.open("today");
  fakes[0].job.onTurnEnd(true);
  const closed = host.closeWithNote(100);
  await assert.rejects(host.startPractice({ subjectId: "fr" }), /beendet/);
  host.kidSays("Hallo?", "today");
  assert.equal(last().messages.at(-2)!.text, "Hallo?");
  assert.match(last().messages.at(-1)!.text, /beendet/);
  await closed;
  assert.equal(fakes.length, 1);
  await new Promise((r) => setTimeout(r, 10));
  const events = (await learning.takeEvents(KID)).map((e) => e.text); // what the next talk hears
  assert.ok(events.includes("While Ibis was away, the kid wrote: Hallo?"));
});

test("a closed host lets go at once and never shows anything again", async () => {
  const { host, fakes, views } = setUp();
  host.open("today");
  fakes[0].job.onTurnEnd(true);
  host.kidSays("Ich will üben", "today");
  fakes[0].job.onTurnEnd(true);
  await host.startPractice({ subjectId: "fr" }); // the talk writes its note in the background (up to 40 s)
  const seen = views.length;
  const started = Date.now();
  host.close();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(Date.now() - started < 1000);
  assert.equal(views.length, seen);
  assert.equal(fakes.every((f) => f.stopped), true);
});

test("a message during the greeting is not lost: the note waits, and without a note it becomes an event", async () => {
  const { host, fakes } = setUp();
  host.open("today");
  host.kidSays("Morgen ist Prüfung", "today"); // the greeting turn still runs
  assert.equal(host.needsNote, true);
  await host.closeWithNote(50); // Claude never answers
  assert.equal(fakes[0].stopped, true);
  const events = (await learning.takeEvents(KID)).map((e) => e.text);
  assert.ok(events.includes("A talk ended without a note. The kid wrote: Morgen ist Prüfung"));
});

test("quitting does not wait for ever when Claude does not write the note", async () => {
  const { host, fakes } = setUp();
  host.open("today");
  fakes[0].job.onTurnEnd(true);
  host.kidSays("Hallo", "today");
  fakes[0].job.onTurnEnd(true);
  const started = Date.now();
  await host.closeWithNote(100);
  assert.ok(Date.now() - started < 1000);
  assert.equal(fakes[0].stopped, true);
  const events = (await learning.takeEvents(KID)).map((e) => e.text);
  assert.ok(events.includes("A talk ended without a note. The kid wrote: Hallo")); // not lost
});

test("events while Ibis is thinking wait for the end of the turn", () => {
  const { host, fakes } = setUp();
  host.open("today");
  assert.equal(host.appEvent("Kid added goal \"Prüfung\""), true);
  assert.equal(fakes[0].sent.length, 1); // still busy with the greeting
  fakes[0].job.onTurnEnd(true);
  assert.equal(fakes[0].sent.length, 2);
  assert.match(fakes[0].sent[1], /^\[app\] Kid added goal/);
  host.close();
});

test("without a conversation, events go to events.jsonl", async () => {
  const { host } = setUp();
  learning.setEventSink((kid, text) => (kid === KID ? host.appEvent(text) : false));
  await learning.pushEvent(KID, "Kid ticked off step");
  assert.deepEqual((await learning.takeEvents(KID)).map((e) => e.text), ["Kid ticked off step"]);
  learning.setEventSink(null);
});

test("a practice owns the panel, a talk episode is prewarmed, and hears the result", async () => {
  const { host, fakes, last } = setUp();
  host.open("today");
  fakes[0].job.onTurnEnd(true);
  await host.startPractice({ subjectId: "fr" });
  assert.equal(last().owner, "practice");
  const practice = fakes.find((f) => f.sent[0]?.includes("ibis:practice-session"))!;
  const warm = fakes.find((f) => f.sent[0]?.includes("wait without saying anything"))!;
  assert.ok(practice && warm);
  assert.equal(host.appEvent("Kid added homework"), false); // written to events.jsonl, read by the next overview
  // the practice ends (without Claude: the kid stops)
  practice.job.onExit("gone");
  await host.practiceAct({ type: "stop" });
  assert.equal(last().owner, "talk");
  warm.job.onTurnEnd(true); // the prewarmed episode finishes its first turn, then gets the news
  assert.match(warm.sent.at(-1)!, /Practice finished: 0 of 0/);
  assert.match(warm.sent.at(-1)!, /get_overview again/);
  host.close();
});

test("a long talk episode is retired after it wrote its note", async () => {
  const { host, fakes } = setUp();
  host.open("today");
  const f = fakes[0];
  for (let i = 0; i < 30; i++) { f.job.onTurnEnd(true); if (i < 29) host.kidSays("Hallo " + i, "today"); }
  await new Promise((r) => setTimeout(r, 10));
  assert.match(f.sent.at(-1)!, /Write your note/);
  f.job.onTurnEnd(true);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(f.stopped, true);
  host.kidSays("Und jetzt?", "today"); // a fresh episode starts
  assert.equal(fakes.length, 2);
  assert.match(fakes[1].sent[0], /A new conversation starts/);
  host.close();
});

test("without Claude, the panel says Ibis is taking a break", () => {
  const { host, fakes, last } = setUp();
  host.open("today");
  fakes[0].job.onExit("Claude Code ist nicht installiert.");
  assert.equal(last().status, "off");
  host.kidSays("Hallo?", "today");
  assert.equal(fakes.length, 1); // no new try right away
  assert.equal(last().messages.at(-1)?.from, "app");
  assert.match(last().messages.at(-1)!.text, /Pause/);
  host.close();
});

test("say with options shows buttons, and talk may not speak during a practice", async () => {
  const { host, fakes, last } = setUp();
  host.open("today");
  fakes[0].job.onTurnEnd(true);
  // talk to the episode through its tool method, like the MCP tool would
  const ep = (host as unknown as { talk: { say: (t: string, o?: string[]) => string } }).talk;
  ep.say("Zusammen planen?", ["Zusammen planen", "Mach du"]);
  assert.deepEqual(last().messages.at(-1)?.options, ["Zusammen planen", "Mach du"]);
  assert.throws(() => ep.say("x", ["1", "2", "3", "4", "5"]), /At most 4/);
  await host.startPractice({ subjectId: "fr" });
  assert.throws(() => ep.say("Hallo"), /practising/);
  host.close();
});

test("during a practice, the prewarmed talk episode may not open pages", async () => {
  const { host, fakes, pages } = setUp();
  host.open("today");
  fakes[0].job.onTurnEnd(true);
  await host.startPractice({ subjectId: "fr" });
  const warm = (host as unknown as { warm: { openPage: (p: string) => string } }).warm;
  assert.throws(() => warm.openPage("practice"), /practising/);
  assert.deepEqual(pages, []);
  host.close();
});
