// v5 → v6: Worksheets know the topics of their tasks.
//
// Goals and plan steps now point to topics (Goal.topicIds, PlanStep.topicId), and what a step practises is its
// scope (shared/topics.ts). Older goals get no topics here: without them a goal is about the whole subject, as it
// was before, so nothing an older goal practised gets narrower by itself. The kid or Ibis chooses topics later.
// A returned sheet does the step whose scope holds all its tasks, so the task copies on older worksheets get the
// topic of the task they were copied from (a variant "<id>~w<n>" from its base).
// Never change this file once shipped; a fix is a new migration.
//
// Safe to run twice: only sheet tasks without topicId are changed, and only changed sheets are written.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const list = async (file: string): Promise<Item[]> => {
  const value = await readJson<unknown>(file, []);
  return Array.isArray(value) ? value.filter((x): x is Item => !!x && typeof x === 'object') : []; // a broken file: nothing to do
};

async function migrateKid(folder: string, log: (m: string) => void): Promise<void> {
  const sheets = await tagSheets(folder);
  if (sheets) log(`${path.basename(folder)}: ${sheets} worksheet(s) know their topics`);
}

// The task copies on worksheets take the topic of their task in tasks.json. Returns how many sheets changed.
async function tagSheets(folder: string): Promise<number> {
  const topicOf = new Map(
    (await list(path.join(folder, 'tasks.json')))
      .filter((t) => typeof t.id === 'string' && typeof t.topicId === 'string')
      .map((t) => [t.id as string, t.topicId as string]),
  );
  let names: string[] = [];
  try {
    names = (await fs.readdir(path.join(folder, 'worksheets'))).filter((n) => n.endsWith('.json'));
  } catch {
    return 0;
  }
  let changed = 0;
  for (const name of names) {
    const file = path.join(folder, 'worksheets', name);
    const sheet = await readJson<unknown>(file, null);
    if (!sheet || typeof sheet !== 'object' || !Array.isArray((sheet as Item).tasks)) continue; // broken: left alone
    let any = false;
    for (const t of (sheet as Item).tasks as unknown[]) {
      if (!t || typeof t !== 'object' || (t as Item).topicId || typeof (t as Item).id !== 'string') continue;
      const topicId = topicOf.get(((t as Item).id as string).replace(/~w\d+$/, ''));
      if (topicId) {
        (t as Item).topicId = topicId;
        any = true;
      }
    }
    if (any) {
      await writeJson(file, sheet);
      changed++;
    }
  }
  return changed;
}

export const sheetTopics: Migration = {
  version: 6,
  name: 'worksheets know the topics of their tasks',
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    for (const kid of kids) await migrateKid(path.join(home, 'kids', kid), log);
  },
};
