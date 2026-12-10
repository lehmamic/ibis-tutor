// subjectDomain.test.ts – The rules of subjects (SubjectList), without files: names, ids, colours, the count of
// material and its stumbling blocks, a subject made for material that goes away, and the level.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KidError } from "../src/main/domain/KidError.ts";
import { SubjectList } from "../src/main/domain/subjects/SubjectList.ts";
import { SUBJECT_PALETTE } from "../src/main/application/subjects/palette.ts";
import { eventText } from "../src/main/infrastructure/events/eventText.ts";
import { subject } from "./fakes/subjects.ts";

const KID = "kim";
const list = (...subjects: ReturnType<typeof subject>[]) => SubjectList.restore(KID, subjects);
const PALETTE = ["#111111", "#222222", "#333333"];

test("adding a subject raises SubjectAdded; a name that is there already is an error the kid sees", () => {
  const l = list(subject("fr", "Französisch"));
  const made = l.add({ name: "Mathe", book: "Mathbuch", color: "#abcdef" }, PALETTE);
  assert.deepEqual(made, { id: "mathe", name: "Mathe", color: "#abcdef", book: "Mathbuch", level: 1, stumblingBlocks: [], material: 0 });
  const events = l.takeEvents();
  assert.deepEqual(events, [{ type: "SubjectAdded", subjectId: "mathe", name: "Mathe" }]);
  assert.ok(eventText(events[0]));
  assert.throws(() => l.add({ name: "französisch" }, PALETTE), (e: unknown) => e instanceof KidError && /«französisch» gibt es schon/.test(e.message));
  assert.deepEqual(l.takeEvents(), []);
});

test("find or make: the subject of that name, else a new one with an id from the name and the next colour", () => {
  const l = list(subject("fr", "Französisch"));
  assert.equal(l.findOrMake({ name: " französisch " }, true, PALETTE).id, "fr");
  const nmg = l.findOrMake({ name: "Natur, Mensch, Gesellschaft und noch mehr" }, true, PALETTE);
  assert.equal(nmg.id, "natur-mensch-ges");
  assert.equal(nmg.color, "#222222"); // the second subject: the second colour
  assert.equal(nmg.fromMaterial, true);
  const again = l.findOrMake({ name: "Natur, Mensch, Geschichte" }, false, PALETTE);
  assert.equal(again.id, "natur-mensch-ges-2");
  assert.ok(again.id.length <= 20);
  assert.equal(again.fromMaterial, undefined);
  assert.equal(again.color, "#333333");
  assert.throws(() => l.findOrMake({ name: "  " }, true, PALETTE), KidError);
  assert.deepEqual(l.takeEvents(), [], "material tells about itself");
});

test("the palette of the app gives a colour to every new subject", () => {
  const l = list();
  for (let i = 0; i < SUBJECT_PALETTE.length + 1; i++) assert.match(l.findOrMake({ name: "Fach " + i }, false, SUBJECT_PALETTE).color, /^#[0-9a-f]{6}$/i);
});

test("approved material counts in its subject and brings its stumbling blocks first, at most six", () => {
  const l = list(subject("fr", "Französisch", { stumblingBlocks: ["a", "b", "c", "d", "e"] }));
  l.materialArrived("fr", ["x", "a"]);
  assert.deepEqual(l.byId("fr"), subject("fr", "Französisch", { material: 1, stumblingBlocks: ["x", "a", "b", "c", "d", "e"] }));
  l.materialArrived("nope", ["y"]);
  assert.equal(l.list().length, 1);
});

test("material that leaves takes its count and its blocks along, but blocks other material gives too stay", () => {
  const l = list(subject("fr", "Französisch", { material: 2, stumblingBlocks: ["a", "b"] }), subject("ma", "Mathe"));
  assert.equal(l.materialLeft("fr", "ma", ["a", "b"], new Set(["b"])), undefined);
  assert.deepEqual(l.byId("fr"), subject("fr", "Französisch", { material: 1, stumblingBlocks: ["b"] }));
  assert.deepEqual(l.byId("ma"), subject("ma", "Mathe", { material: 1, stumblingBlocks: ["a", "b"] }));
});

test("a subject made for material may go away once its last material left; one the kid made never", () => {
  const l = list(subject("nmg", "NMG", { material: 1, fromMaterial: true }), subject("fr", "Französisch", { material: 1 }), subject("ma", "Mathe"));
  assert.equal(l.materialLeft("nmg", "ma", [], new Set())?.id, "nmg");
  assert.equal(l.materialLeft("fr", "ma", [], new Set()), undefined);
  l.remove("nmg");
  assert.deepEqual(l.list().map((s) => s.id), ["fr", "ma"]);
});

test("the level of a subject", () => {
  const l = list(subject("fr", "Französisch"));
  l.setLevel("fr", 3);
  assert.equal(l.byId("fr")?.level, 3);
  assert.deepEqual(l.toFiles().subjects[0].level, 3);
});
