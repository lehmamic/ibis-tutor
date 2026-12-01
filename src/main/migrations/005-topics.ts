// v4 → v5: Subjects have topics (topics.json). Words, tasks and material belong to one topic (topicId).
// Before, everything hung directly at the subject. Each subject that has words, tasks or
// approved material gets one topic «Bisheriger Stoff» with all of it; the kid can rename it, split it by moving
// material, or merge it later. Material still waiting for approval gets its topic when it is approved.
// Shipped with the first release that has topics (after 1.0.0-alpha.4). Never change this file; a fix is a new migration.
//
// Safe to run twice: the topic id is fixed per subject (tp-<subject>-bisher), only things without a
// topicId get one, and topics.json is written last and only gains the topics that are missing.

import fs from "node:fs/promises";
import path from "node:path";
import { readJson, writeJson } from "../storage.ts";
import type { Migration } from "./runner.ts";

const NAME = "Bisheriger Stoff";
type Item = { subject?: unknown; topicId?: unknown; status?: unknown };
const list = async (file: string): Promise<Item[]> => {
  const value = await readJson<unknown>(file, []);
  return Array.isArray(value) ? value.filter((x): x is Item => !!x && typeof x === "object") : []; // a broken file: nothing to do
};
// One fixed id per subject, the same in every run. Subjects whose ids look alike after cleaning
// (e.g. "a_b" and "a-b") get a number in the order of subjects.json, so no two share a topic.
function topicIds(subjects: string[]): Map<string, string> {
  const ids = new Map<string, string>();
  const taken = new Set<string>();
  for (const s of subjects) {
    const base = "tp-" + (s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "fach");
    let id = base + "-bisher";
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}-bisher`;
    taken.add(id);
    ids.set(s, id);
  }
  return ids;
}

async function migrateKid(folder: string, log: (m: string) => void): Promise<void> {
  const subjects = [...new Set((await list(path.join(folder, "subjects.json"))).map((s) => (s as { id?: unknown }).id).filter((id): id is string => typeof id === "string"))];
  const ids = topicIds(subjects);
  const topicIdOf = (subject: string) => ids.get(subject)!;
  const files = { words: path.join(folder, "words.json"), tasks: path.join(folder, "tasks.json"), material: path.join(folder, "material.json") };
  const words = await list(files.words), tasks = await list(files.tasks), material = await list(files.material);
  const used = new Set<string>();
  const tag = (items: Item[], take: (x: Item) => boolean) => {
    let n = 0;
    for (const x of items) {
      if (typeof x.subject !== "string" || !subjects.includes(x.subject) || x.topicId || !take(x)) continue;
      x.topicId = topicIdOf(x.subject);
      used.add(x.subject);
      n++;
    }
    return n;
  };
  const w = tag(words, () => true), t = tag(tasks, () => true), m = tag(material, (x) => x.status === "approved");
  if (w) await writeJson(files.words, words);
  if (t) await writeJson(files.tasks, tasks);
  if (m) await writeJson(files.material, material);
  // Subjects tagged in an earlier, interrupted run count too.
  for (const x of [...words, ...tasks, ...material]) if (typeof x.subject === "string" && ids.has(x.subject) && x.topicId === topicIdOf(x.subject)) used.add(x.subject);
  if (!used.size) return;
  const topicsFile = path.join(folder, "topics.json");
  const topics = await list(topicsFile);
  const missing = [...used].filter((s) => !topics.some((x) => (x as { id?: unknown }).id === topicIdOf(s)));
  if (!missing.length) return;
  const created = new Date().toISOString();
  await writeJson(topicsFile, [...topics, ...missing.map((s) => ({ id: topicIdOf(s), subject: s, name: NAME, status: "active", created }))]);
  log(`${path.basename(folder)}: ${missing.length} topic(s) «${NAME}» (${w} words, ${t} tasks, ${m} material)`);
}

export const topics: Migration = {
  version: 5,
  name: "subjects have topics (topics.json), words, tasks and material a topicId",
  async run({ home, log }) {
    let kids: string[] = [];
    try { kids = (await fs.readdir(path.join(home, "kids"))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n)); } catch { return; }
    for (const kid of kids) await migrateKid(path.join(home, "kids", kid), log);
  },
};
