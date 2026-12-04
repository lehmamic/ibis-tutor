// v5 → v6: Learning goals and their plan steps know their topics.
//
// Goals had only a free list of what comes in them (Goal.topics). Now a goal points to the topics of its
// subject (Goal.topicIds), and a plan step to the topic it practises (PlanStep.topicId), so a practice or a
// sheet for it uses only the tasks and words of that topic.
// This migration links what is clear without guessing: an active goal without topics whose subject has
// exactly one topic gets that topic, and so do its open steps. Every other goal stays as it is; the kid or
// Ibis chooses its topics later (until then its steps practise the whole subject, like before).
// A step on a topic is done only by a sheet of that topic, and a sheet's topic comes from its tasks
// (shared/topics.ts, sheetTopic). So the task copies on older worksheets get the topic of the task they were
// copied from (a variant "<id>~w<n>" from its base), and a sheet printed before the update still does its step.
// Never change this file once shipped; a fix is a new migration.
//
// Safe to run twice: only goals without topicIds, steps and sheet tasks without topicId are changed, and only
// changed files are written.

import fs from "node:fs/promises";
import path from "node:path";
import { readJson, writeJson } from "../storage.ts";
import type { Migration } from "./runner.ts";

type Item = Record<string, unknown>;
const list = async (file: string): Promise<Item[]> => {
  const value = await readJson<unknown>(file, []);
  return Array.isArray(value) ? value.filter((x): x is Item => !!x && typeof x === "object") : []; // a broken file: nothing to do
};

async function migrateKid(folder: string, log: (m: string) => void): Promise<void> {
  const files = { goals: path.join(folder, "goals.json"), plan: path.join(folder, "plan.json") };
  const [goals, plan, topics] = await Promise.all([list(files.goals), list(files.plan), list(path.join(folder, "topics.json"))]);
  const live = topics.filter((t) => typeof t.id === "string" && typeof t.subject === "string" && !t.mergedInto);
  const before = { goals: JSON.stringify(goals), plan: JSON.stringify(plan) };
  let linked = 0, steps = 0;
  for (const goal of goals) {
    if (goal.status !== "active" || typeof goal.id !== "string") continue;
    let ids = Array.isArray(goal.topicIds) ? goal.topicIds.filter((x): x is string => typeof x === "string") : [];
    if (!ids.length) {
      const own = live.filter((t) => t.subject === goal.subject);
      if (own.length !== 1) continue;
      ids = [own[0].id as string];
      goal.topicIds = ids;
      linked++;
    }
    if (ids.length !== 1) continue; // a goal on more topics: its steps were planned without them
    for (const s of plan) if (s.goalId === goal.id && s.status === "open" && !s.topicId) { s.topicId = ids[0]; steps++; }
  }
  if (JSON.stringify(goals) !== before.goals) await writeJson(files.goals, goals);
  if (JSON.stringify(plan) !== before.plan) await writeJson(files.plan, plan);
  const sheets = await tagSheets(folder);
  if (linked || steps || sheets) log(`${path.basename(folder)}: ${linked} goal(s) linked to their topic, ${steps} open step(s), ${sheets} worksheet(s)`);
}

// The task copies on worksheets take the topic of their task in tasks.json. Returns how many sheets changed.
async function tagSheets(folder: string): Promise<number> {
  const topicOf = new Map((await list(path.join(folder, "tasks.json")))
    .filter((t) => typeof t.id === "string" && typeof t.topicId === "string").map((t) => [t.id as string, t.topicId as string]));
  let names: string[] = [];
  try { names = (await fs.readdir(path.join(folder, "worksheets"))).filter((n) => n.endsWith(".json")); } catch { return 0; }
  let changed = 0;
  for (const name of names) {
    const file = path.join(folder, "worksheets", name);
    const sheet = await readJson<unknown>(file, null);
    if (!sheet || typeof sheet !== "object" || !Array.isArray((sheet as Item).tasks)) continue; // broken: left alone
    let any = false;
    for (const t of (sheet as Item).tasks as unknown[]) {
      if (!t || typeof t !== "object" || (t as Item).topicId || typeof (t as Item).id !== "string") continue;
      const topicId = topicOf.get(((t as Item).id as string).replace(/~w\d+$/, ""));
      if (topicId) { (t as Item).topicId = topicId; any = true; }
    }
    if (any) { await writeJson(file, sheet); changed++; }
  }
  return changed;
}

export const goalTopics: Migration = {
  version: 6,
  name: "learning goals and plan steps know their topics",
  async run({ home, log }) {
    let kids: string[] = [];
    try { kids = (await fs.readdir(path.join(home, "kids"))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n)); } catch { return; }
    for (const kid of kids) await migrateKid(path.join(home, "kids", kid), log);
  },
};
