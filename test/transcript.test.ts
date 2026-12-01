// transcript.test.ts – What was said in a talk is written down at once, and reaches the journal
// even when the talk ends without a note (app closed, crashed, Claude did not answer).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-transcript-"));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const learning = await import("../src/main/learning.ts");
const transcript = await import("../src/main/ibis/transcript.ts");

let n = 0;
const newKid = () => "kid-" + n++;
const linesOf = async (kid: string) => {
  try { return (await fs.readFile(transcript.transcriptFile(kid), "utf8")).trim().split("\n").map((l) => JSON.parse(l)); } catch { return []; }
};

test("every message is written down at once, in order", async () => {
  const kid = newKid();
  await Promise.all([transcript.record(kid, "t1", "ibis", "Hallo!"), transcript.record(kid, "t1", "kid", "Morgen ist Prüfung")]);
  assert.deepEqual((await linesOf(kid)).map((l) => [l.talk, l.from, l.text]), [["t1", "ibis", "Hallo!"], ["t1", "kid", "Morgen ist Prüfung"]]);
});

test("a note makes the lines of its talk go away, other talks stay", async () => {
  const kid = newKid();
  await transcript.record(kid, "t1", "kid", "alt");
  await transcript.record(kid, "t2", "kid", "neu");
  await transcript.forget(kid, "t1");
  assert.deepEqual((await linesOf(kid)).map((l) => l.text), ["neu"]);
  await transcript.forget(kid, "t2");
  await assert.rejects(fs.access(transcript.transcriptFile(kid))); // nothing left: no file
});

test("a talk without a note goes into the journal, word for word, one entry per talk", async () => {
  const kid = newKid();
  await transcript.record(kid, "t1", "ibis", "Was ist dran?");
  await transcript.record(kid, "t1", "kid", "Franz Wörter");
  await transcript.record(kid, "t2", "kid", "Noch da?");
  assert.equal(await transcript.toJournal(kid, "t1"), 1);
  assert.deepEqual((await linesOf(kid)).map((l) => l.talk), ["t2"]); // only that talk
  assert.equal(await transcript.toJournal(kid), 1);                  // app start: all that is left
  const journal = await learning.readJournal(kid);
  assert.deepEqual(journal.map((j) => j.kind), ["talk", "talk"]);
  assert.equal(journal[0].text, "Talk ended without a note. Last messages: Ibis: Was ist dran? | Kind: Franz Wörter");
  assert.match(journal[1].text, /Kind: Noch da\?$/);
  assert.equal(await transcript.toJournal(kid), 0); // twice is fine
});

test("a long talk keeps its newest messages, within one journal entry", () => {
  const lines = Array.from({ length: 40 }, (_, i) => ({ at: "", talk: "t", from: (i % 2 ? "kid" : "ibis") as "kid" | "ibis", text: `Nachricht ${i} mit etwas mehr Text` }));
  const text = transcript.journalText(lines);
  assert.ok(text.length <= 500);
  assert.match(text, /Nachricht 39 mit etwas mehr Text$/);
  assert.doesNotMatch(text, /Nachricht 0 /);
});

test("a broken file or broken lines never crash", async () => {
  const kid = newKid();
  await fs.mkdir(path.dirname(transcript.transcriptFile(kid)), { recursive: true });
  await fs.writeFile(transcript.transcriptFile(kid), "{ kaputt\n" + JSON.stringify({ at: "", talk: "t1", from: "kid", text: "ok" }) + "\n[1,2]\n");
  assert.equal(await transcript.toJournal(kid), 1);
  assert.match((await learning.readJournal(kid))[0].text, /Kind: ok$/);
  assert.equal(await transcript.toJournal(newKid()), 0); // no file at all
});
