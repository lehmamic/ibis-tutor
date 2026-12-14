// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: learning.json is written once and never rebuilt, and only changed files are written.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);

type State = { box: number; streak: 0; last: string | null };

// Why this mapping: each old compartment goes to the new one with the rest closest to its own, and none to the last: a word becomes secure only by the new counting rule.
const NEW_BOX = [1, 2, 3, 3, 4, 4];

const day = (x: unknown): string | null =>
  typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null;

const exists = (file: string): Promise<boolean> =>
  fs.access(file).then(
    () => true,
    () => false,
  );

function fromCards(cards: unknown): Map<string, State> {
  const states = new Map<string, State>();
  if (!isItem(cards)) return states;
  for (const [id, card] of Object.entries(cards)) {
    if (!isItem(card)) continue;
    const old = typeof card.box === 'number' && Number.isFinite(card.box) ? Math.round(card.box) : 0;
    const box = NEW_BOX[Math.min(NEW_BOX.length - 1, Math.max(0, old))];
    states.set(id, { box, streak: 0, last: day(card.last) });
  }
  return states;
}

async function addPractisedTasks(folder: string, states: Map<string, State>): Promise<void> {
  let names: string[] = [];
  try {
    names = (await fs.readdir(path.join(folder, 'sessions'))).filter((n) => n.endsWith('.json'));
  } catch {
    return;
  }
  const lastDay = new Map<string, string | null>();
  for (const name of names) {
    const session = await readJson<unknown>(path.join(folder, 'sessions', name), null);
    if (!isItem(session) || !Array.isArray(session.tasks)) continue;
    const date = day(session.date);
    for (const task of session.tasks.filter(isItem)) {
      if (typeof task.taskId !== 'string' || !task.taskId) continue;
      const known = lastDay.get(task.taskId) ?? null;
      lastDay.set(task.taskId, (date ?? '') > (known ?? '') ? date : known);
    }
  }
  for (const [id, last] of lastDay) if (!states.has(id)) states.set(id, { box: 1, streak: 0, last });
}

async function dropSubjectLevels(folder: string): Promise<void> {
  const file = path.join(folder, 'subjects.json');
  const subjects = await readJson<unknown>(file, null);
  if (!Array.isArray(subjects)) return;
  const levelled = subjects.filter(isItem).filter((s) => 'level' in s || 'levelSession' in s);
  for (const subject of levelled) {
    delete subject.level;
    delete subject.levelSession;
  }
  if (levelled.length) await writeJson(file, subjects);
}

async function migrateKid(folder: string): Promise<number> {
  const learning = path.join(folder, 'learning.json');
  const flashcards = path.join(folder, 'flashcards.json');
  const cards = await readJson<unknown>(flashcards, null);
  let count = 0;
  if (!(await exists(learning))) {
    const states = fromCards(cards);
    await addPractisedTasks(folder, states);
    count = states.size;
    if (count) await writeJson(learning, Object.fromEntries(states));
  }
  // Why only a readable file goes: a broken one stays for a look by hand, the app ignores it.
  if (isItem(cards)) await fs.rm(flashcards, { force: true });
  await dropSubjectLevels(folder);
  return count;
}

export const learningStates: Migration = {
  version: 10,
  name: 'words and tasks share one learning state per item in learning.json, a subject has no level any more',
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    let items = 0;
    for (const kid of kids) items += await migrateKid(path.join(home, 'kids', kid));
    if (items) log(`${items} item(s) got a learning state`);
  },
};
