// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: a profile with "about" keeps it, and topics with objectives are left alone.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);

const MAX_OBJECTIVES = 20;
const OBJECTIVE_LENGTH = 160;
const MAX_MERGE_HOPS = 50;

const sameWords = (a: string, b: string): boolean =>
  a.trim().localeCompare(b.trim(), 'de', { sensitivity: 'accent' }) === 0;

async function renameGoal(folder: string): Promise<boolean> {
  const file = path.join(folder, 'profile.json');
  const profile = await readJson<unknown>(file, null);
  if (!isItem(profile) || !('goal' in profile)) return false;
  if (typeof profile.about !== 'string') profile.about = typeof profile.goal === 'string' ? profile.goal : '';
  delete profile.goal;
  await writeJson(file, profile);
  return true;
}

async function approvedObjectives(folder: string): Promise<{ topicId: string; lines: string[] }[]> {
  let names: string[] = [];
  try {
    names = (await fs.readdir(path.join(folder, 'inbox'))).filter((n) => n.endsWith('.json')).sort();
  } catch {
    return [];
  }
  const found: { topicId: string; lines: string[] }[] = [];
  for (const name of names) {
    const job = await readJson<unknown>(path.join(folder, 'inbox', name), null);
    if (!isItem(job) || job.status !== 'approved' || typeof job.topicId !== 'string') continue;
    const goals = isItem(job.result) && Array.isArray(job.result.goals) ? job.result.goals : [];
    const lines = goals.filter((g): g is string => typeof g === 'string');
    if (lines.length) found.push({ topicId: job.topicId, lines });
  }
  return found;
}

function liveTopic(topics: Item[], id: string): Item | undefined {
  let topic = topics.find((t) => t.id === id);
  for (let hops = 0; topic && typeof topic.mergedInto === 'string' && hops < MAX_MERGE_HOPS; hops++)
    topic = topics.find((t) => t.id === topic!.mergedInto);
  return topic && typeof topic.mergedInto !== 'string' ? topic : undefined;
}

async function topicObjectives(folder: string): Promise<number> {
  const file = path.join(folder, 'topics.json');
  const list = await readJson<unknown>(file, null);
  if (!Array.isArray(list)) return 0;
  const topics = list.filter(isItem);
  const untouched = new Set(topics.filter((t) => !Array.isArray(t.objectives)));
  const changed = new Set<Item>();
  for (const { topicId, lines } of await approvedObjectives(folder)) {
    const topic = liveTopic(topics, topicId);
    if (!topic || !untouched.has(topic)) continue;
    const have = (topic.objectives as string[] | undefined) ?? [];
    for (const raw of lines) {
      const line = raw.replace(/\s+/g, ' ').trim().slice(0, OBJECTIVE_LENGTH);
      if (line && have.length < MAX_OBJECTIVES && !have.some((o) => sameWords(o, line))) have.push(line);
    }
    if (have.length) {
      topic.objectives = have;
      changed.add(topic);
    }
  }
  if (changed.size) await writeJson(file, list);
  return changed.size;
}

export const profileAbout: Migration = {
  version: 8,
  name: 'the profile says "about" instead of "goal", topics keep the objectives of approved material',
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    for (const kid of kids) {
      const folder = path.join(home, 'kids', kid);
      const renamed = await renameGoal(folder);
      const topics = await topicObjectives(folder);
      if (renamed || topics)
        log(`${kid}: profile ${renamed ? 'renamed goal to about' : 'unchanged'}, ${topics} topic(s) got objectives`);
    }
  },
};
