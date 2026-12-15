// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: a subject without stumblingBlocks and a job with a topicId are left alone.
// Why the blocks are not copied anywhere: the app derives them from the approved job's result and its topicId.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);
const texts = (x: unknown): string[] => (Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : []);

const MAX_MERGES = 20;

function liveId(topics: Item[], id: unknown): string | undefined {
  let topic = topics.find((t) => t.id === id);
  for (let hops = 0; topic && typeof topic.mergedInto === 'string' && hops < MAX_MERGES; hops++) {
    const into = topic.mergedInto;
    topic = topics.find((t) => t.id === into);
  }
  return typeof topic?.id === 'string' ? topic.id : undefined;
}

const listIn = async (file: string): Promise<Item[]> => {
  const list = await readJson<unknown>(file, []);
  return Array.isArray(list) ? list.filter(isItem) : [];
};

async function jobFiles(folder: string): Promise<string[]> {
  try {
    return (await fs.readdir(folder)).filter((n) => n.endsWith('.json')).map((n) => path.join(folder, n));
  } catch {
    // Why silent: a kid without an inbox folder has no jobs to give a topic.
    return [];
  }
}

type KidResult = { placed: number; dropped: number };

async function migrateKid(folder: string): Promise<KidResult> {
  const subjectsFile = path.join(folder, 'subjects.json');
  const subjects = await readJson<unknown>(subjectsFile, null);
  const withBlocks = Array.isArray(subjects) ? subjects.filter(isItem).filter((s) => 'stumblingBlocks' in s) : [];
  const topics = await listIn(path.join(folder, 'topics.json'));
  const items = [
    ...(await listIn(path.join(folder, 'tasks.json'))),
    ...(await listIn(path.join(folder, 'words.json'))),
  ];
  const given = new Map<string, Set<string>>();
  let placed = 0;
  for (const file of await jobFiles(path.join(folder, 'inbox'))) {
    const job = await readJson<unknown>(file, null);
    if (!isItem(job) || job.status !== 'approved' || !isItem(job.result)) continue;
    const blocks = texts(job.result.stumblingBlocks);
    const subject = String(job.subjectId ?? '');
    given.set(subject, new Set([...(given.get(subject) ?? []), ...blocks]));
    const mistakes = Array.isArray(job.result.mistakes) && job.result.mistakes.length > 0;
    if ((!blocks.length && !mistakes) || liveId(topics, job.topicId)) continue;
    const topicId = items.map((x) => (x.jobId === job.id ? liveId(topics, x.topicId) : undefined)).find(Boolean);
    if (!topicId) continue;
    job.topicId = topicId;
    await writeJson(file, job);
    placed++;
  }
  let dropped = 0;
  for (const subject of withBlocks) {
    const kept = given.get(String(subject.id ?? '')) ?? new Set();
    dropped += texts(subject.stumblingBlocks).filter((b) => !kept.has(b)).length;
    delete subject.stumblingBlocks;
  }
  if (withBlocks.length) await writeJson(subjectsFile, subjects);
  return { placed, dropped };
}

export const topicStumblingBlocks: Migration = {
  version: 15,
  name: 'stumbling blocks belong to the topic of their material: subjects lose stumblingBlocks, approved jobs get a topic',
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    let placed = 0;
    let dropped = 0;
    for (const kid of kids) {
      const done = await migrateKid(path.join(home, 'kids', kid));
      placed += done.placed;
      dropped += done.dropped;
    }
    if (placed) log(`${placed} approved job(s) got the topic of their content`);
    if (dropped) log(`${dropped} subject stumbling block(s) without an approved job dropped`);
  },
};
