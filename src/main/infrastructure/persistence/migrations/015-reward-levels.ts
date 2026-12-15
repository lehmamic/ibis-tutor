// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: the floor only rises, its stars are set only with it, and the known blocks are a set.
// Why the highest box is guessed from right answers: a box needs three right answers more than the one below it, so
// this guess is never lower than the real height and a card that fell back pays no box-up stars twice.
// Why the rules are copied here: the domain rules may change later; this step must keep doing what it did when it shipped.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);

const OLD_STARS_PER_LEVEL = 400;
const FIRST_LEVEL_STARS = 180;
const LEVEL_STEP_STARS = 80;
const MIN_BLOCK_MISSES = 2;
const OVERCOME_BOX = 3;
const FIRST_BOX = 1;
const LAST_BOX = 5;
const RIGHT_PER_BOX = 3;

const MAX_STARS = 1e12;

const whole = (n: unknown): number => Math.min(MAX_STARS, Math.max(0, Math.floor(Number(n) || 0)));

const oldLevel = (stars: number): number => Math.floor(stars / OLD_STARS_PER_LEVEL) + 1;

const starsForLevels = (count: number): number =>
  count * FIRST_LEVEL_STARS + (LEVEL_STEP_STARS * count * (count - 1)) / 2;

function newLevel(stars: number): number {
  const half = LEVEL_STEP_STARS / 2;
  const b = FIRST_LEVEL_STARS - half;
  let count = Math.max(0, Math.floor((-b + Math.sqrt(b * b + 4 * half * stars)) / (2 * half)));
  while (count > 0 && starsForLevels(count) > stars) count--;
  while (starsForLevels(count + 1) <= stars) count++;
  return count + 1;
}

async function sessionTasks(folder: string): Promise<Item[]> {
  let names: string[] = [];
  try {
    names = (await fs.readdir(path.join(folder, 'sessions'))).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  const tasks: Item[] = [];
  for (const name of names) {
    const session = await readJson<unknown>(path.join(folder, 'sessions', name), null);
    if (isItem(session) && Array.isArray(session.tasks)) tasks.push(...session.tasks.filter(isItem));
  }
  return tasks;
}

async function overcomeBlocks(folder: string): Promise<string[]> {
  const states = await readJson<unknown>(path.join(folder, 'learning.json'), null);
  const boxOf = (id: string): number => {
    const state = isItem(states) ? states[id] : undefined;
    return isItem(state) ? whole(state.box) : 0;
  };
  const missed = new Map<string, { n: number; items: Set<string> }>();
  for (const t of await sessionTasks(folder)) {
    const itemId = typeof t.taskId === 'string' ? t.taskId : typeof t.wordId === 'string' ? t.wordId : undefined;
    if (t.correct === true || typeof t.tag !== 'string' || !t.tag || !itemId) continue;
    const block = missed.get(t.tag) ?? { n: 0, items: new Set<string>() };
    block.n++;
    block.items.add(itemId);
    missed.set(t.tag, block);
  }
  return [...missed]
    .filter(([, b]) => b.n >= MIN_BLOCK_MISSES && [...b.items].every((id) => boxOf(id) >= OVERCOME_BOX))
    .map(([tag]) => tag);
}

const itemOf = (t: Item): string | undefined =>
  typeof t.wordId === 'string' ? t.wordId : typeof t.taskId === 'string' ? t.taskId : undefined;

async function rememberTops(folder: string): Promise<number> {
  const file = path.join(folder, 'learning.json');
  const states = await readJson<unknown>(file, null);
  if (!isItem(states)) return 0;
  const rights = new Map<string, number>();
  for (const t of await sessionTasks(folder)) {
    const id = itemOf(t);
    if (id && t.correct === true) rights.set(id, (rights.get(id) ?? 0) + 1);
  }
  let marked = 0;
  for (const [id, state] of Object.entries(states)) {
    if (!isItem(state) || typeof state.top === 'number') continue;
    const top = Math.min(LAST_BOX, FIRST_BOX + Math.floor((rights.get(id) ?? 0) / RIGHT_PER_BOX));
    if (top <= whole(state.box)) continue;
    state.top = top;
    marked++;
  }
  if (marked) await writeJson(file, states);
  return marked;
}

async function migrateProfile(folder: string): Promise<string | null> {
  const file = path.join(folder, 'profile.json');
  const profile = await readJson<unknown>(file, null);
  if (!isItem(profile)) return null;
  const stars = whole(profile.stars);
  const before = oldLevel(stars);
  const floor = Math.max(whole(profile.levelFloor), before > newLevel(stars) ? before : 0);
  const known = Array.isArray(profile.overcomeBlocks)
    ? profile.overcomeBlocks.filter((b): b is string => typeof b === 'string')
    : [];
  const blocks = [...new Set([...known, ...(await overcomeBlocks(folder))])];
  const floorMoved = floor > 0 && floor !== profile.levelFloor;
  const floorStarsMissing = floor > 0 && typeof profile.levelFloorStars !== 'number';
  const changed = floorMoved || floorStarsMissing || blocks.length !== known.length;
  if (!changed) return null;
  if (floor > 0) profile.levelFloor = floor;
  if (floorMoved || floorStarsMissing) profile.levelFloorStars = stars;
  profile.overcomeBlocks = blocks;
  await writeJson(file, profile);
  return `level ${before} before, ${Math.max(floor, newLevel(stars))} now, ${blocks.length} block(s) beaten before`;
}

export const rewardLevels: Migration = {
  version: 15,
  name: 'levels need more stars each; nobody sinks below the old level, blocks beaten and boxes reached before give no stars again',
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    for (const kid of kids) {
      const folder = path.join(home, 'kids', kid);
      const done = await migrateProfile(folder);
      if (done) log(`a profile: ${done}`);
      const tops = await rememberTops(folder);
      if (tops) log(`a profile: ${tops} card(s) fell back before and pay no box-up stars again`);
    }
  },
};
