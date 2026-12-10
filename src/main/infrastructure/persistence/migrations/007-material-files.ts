// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: only entries with "file" and jobs with "batch", a file or no kind are changed.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);

async function migrateKid(folder: string, log: (m: string) => void): Promise<void> {
  const entries = await entryFiles(folder);
  const jobs = await cleanJobs(folder, entries);
  if (entries.changed || jobs)
    log(`${path.basename(folder)}: ${entries.changed} material entr(ies) with a file list, ${jobs} job(s) cleaned up`);
}

async function entryFiles(folder: string): Promise<{ ids: Set<string>; changed: number }> {
  const file = path.join(folder, 'material.json');
  const list = await readJson<unknown>(file, null);
  if (!Array.isArray(list)) return { ids: new Set(), changed: 0 };
  let changed = 0;
  for (const e of list) {
    if (!isItem(e) || !('file' in e)) continue;
    const files = Array.isArray(e.files) ? e.files.filter((f): f is string => typeof f === 'string') : [];
    if (!files.length && typeof e.file === 'string' && e.file) files.push(e.file);
    e.files = files;
    delete e.file;
    changed++;
  }
  if (changed) await writeJson(file, list);
  return {
    ids: new Set(
      list
        .filter(isItem)
        .map((e) => e.id)
        .filter((id): id is string => typeof id === 'string'),
    ),
    changed,
  };
}

async function cleanJobs(folder: string, entries: { ids: Set<string> }): Promise<number> {
  let names: string[] = [];
  try {
    names = (await fs.readdir(path.join(folder, 'inbox'))).filter((n) => n.endsWith('.json'));
  } catch {
    return 0;
  }
  let changed = 0;
  for (const name of names) {
    const file = path.join(folder, 'inbox', name);
    const job = await readJson<unknown>(file, null);
    if (!isItem(job)) continue;
    let any = false;
    // Why batches are dropped, not merged: their jobs were read and maybe approved one by one.
    if ('batch' in job) {
      delete job.batch;
      any = true;
    }
    if (typeof job.kind !== 'string') {
      job.kind = job.file || job.text ? 'material' : 'exercises';
      any = true;
    }
    // Why: its files are in material.json now, one place for each fact.
    if (job.kind === 'material' && job.file && typeof job.materialId === 'string' && entries.ids.has(job.materialId)) {
      job.file = '';
      any = true;
    }
    if (any) {
      await writeJson(file, job);
      changed++;
    }
  }
  return changed;
}

export const materialFiles: Migration = {
  version: 7,
  name: 'material holds a list of files',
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
