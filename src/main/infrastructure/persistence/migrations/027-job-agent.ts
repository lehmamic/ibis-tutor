// Why never change this file once it shipped: a fix is a new migration.
// Why safe to run twice: only a timing without an agent gets one.
// Why Claude: up to this version no other agent could do a job.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);

// Why silent: a folder without kids or without an inbox has no job to change.
const namesIn = (folder: string): Promise<string[]> => fs.readdir(folder).catch(() => []);

async function nameAgent(file: string): Promise<boolean> {
  const job = await readJson<unknown>(file, null);
  if (!isItem(job) || !isItem(job.timing) || 'agent' in job.timing) return false;
  await writeJson(file, { ...job, timing: { ...job.timing, agent: 'claude' } });
  return true;
}

export const jobAgent: Migration = {
  version: 27,
  name: 'a finished job names the agent that did it',
  async run({ home, log }) {
    const kids = path.join(home, 'kids');
    let changed = 0;
    for (const kid of (await namesIn(kids)).filter((n) => /^[a-z0-9-]{1,40}$/.test(n))) {
      const inbox = path.join(kids, kid, 'inbox');
      for (const name of (await namesIn(inbox)).filter((n) => n.endsWith('.json')))
        if (await nameAgent(path.join(inbox, name))) changed++;
    }
    if (changed) log(`${changed} job(s) name their agent`);
  },
};
