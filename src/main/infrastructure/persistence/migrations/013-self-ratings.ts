// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: entries already in ratings.json win, and a goal without topicLevels is left alone.

import fs from 'node:fs/promises';
import path from 'node:path';

import { today } from '../../../../shared/contracts/dates.ts';
import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);

const LEVELS = new Set(['known', 'unsure', 'new']);
const MAX_MERGES = 20;

function liveId(topics: Item[], id: string): string | undefined {
  let topic = topics.find((t) => t.id === id);
  for (let hops = 0; topic && typeof topic.mergedInto === 'string' && hops < MAX_MERGES; hops++) {
    const into = topic.mergedInto;
    topic = topics.find((t) => t.id === into);
  }
  return typeof topic?.id === 'string' ? topic.id : undefined;
}

// Why a later goal wins: the kid rated the topic again for the newer exam.
function ratingsOf(goals: Item[], topics: Item[]): Map<string, string> {
  const levels = new Map<string, string>();
  const byCreated = [...goals].sort((a, b) => String(a.created ?? '').localeCompare(String(b.created ?? '')));
  for (const goal of byCreated) {
    if (!isItem(goal.topicLevels)) continue;
    for (const [key, level] of Object.entries(goal.topicLevels)) {
      const topic = liveId(topics, key);
      if (topic && typeof level === 'string' && LEVELS.has(level)) levels.set(topic, level);
    }
  }
  return levels;
}

async function migrateKid(folder: string, day: string): Promise<number> {
  const goalsFile = path.join(folder, 'goals.json');
  const goals = await readJson<unknown>(goalsFile, null);
  if (!Array.isArray(goals)) return 0;
  const rated = goals.filter(isItem).filter((g) => 'topicLevels' in g);
  if (!rated.length) return 0;
  const topicList = await readJson<unknown>(path.join(folder, 'topics.json'), []);
  const topics = Array.isArray(topicList) ? topicList.filter(isItem) : [];
  const ratingsFile = path.join(folder, 'ratings.json');
  const old = await readJson<unknown>(ratingsFile, null);
  const ratings: Item = isItem(old) ? { ...old } : {};
  let added = 0;
  for (const [topic, level] of ratingsOf(rated, topics)) {
    if (topic in ratings) continue;
    ratings[topic] = { level, date: day };
    added++;
  }
  if (added) await writeJson(ratingsFile, ratings);
  for (const goal of rated) delete goal.topicLevels;
  await writeJson(goalsFile, goals);
  return added;
}

export const selfRatings: Migration = {
  version: 13,
  name: "a self-rating belongs to the kid and the topic, with a date: goals' topicLevels move to ratings.json",
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    const day = today();
    let moved = 0;
    for (const kid of kids) moved += await migrateKid(path.join(home, 'kids', kid), day);
    if (moved) log(`${moved} self-rating(s) moved to ratings.json`);
  },
};
