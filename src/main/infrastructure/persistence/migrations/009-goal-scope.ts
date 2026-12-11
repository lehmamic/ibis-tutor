// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: a goal that already has a scope is left alone, and only changed files are written.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);
const texts = (x: unknown): string[] =>
  Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string' && !!t.trim()) : [];

function moveToScope(goal: Item): boolean {
  if (isItem(goal.scope)) return false;
  const lines = texts(goal.topics);
  goal.scope = { topicIds: texts(goal.topicIds), ...(lines.length ? { limit: { text: lines.join('; ') } } : {}) };
  delete goal.topics;
  delete goal.topicIds;
  return true;
}

async function migrateKid(folder: string): Promise<number> {
  const file = path.join(folder, 'goals.json');
  const goals = await readJson<unknown>(file, null);
  if (!Array.isArray(goals)) return 0;
  const changed = goals.filter(isItem).filter(moveToScope).length;
  if (changed) await writeJson(file, goals);
  return changed;
}

export const goalScope: Migration = {
  version: 9,
  name: "goals keep their topics and free lines in a scope: topicIds and a limit in the kid's words",
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    for (const kid of kids) {
      const goals = await migrateKid(path.join(home, 'kids', kid));
      if (goals) log(`${kid}: ${goals} goal(s) got a scope`);
    }
  },
};
