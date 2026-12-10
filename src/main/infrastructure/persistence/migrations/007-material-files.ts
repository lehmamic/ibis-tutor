// v6 → v7: Material holds a list of files.
//
// Files uploaded together are one material now: one entry in material.json with all its files, one job, one
// approval. Before, every file was its own material, and files uploaded together only shared a "batch" in
// their jobs. Here every entry gets its file as a list (file → files), and the jobs lose what is not used
// any more: the batch, and the file of a material job (its files are in material.json, one place for each fact).
// A job without a kind (very old) gets it written down. Material uploaded together before stays apart: its
// jobs were read and maybe approved one by one, so they keep their own subject, topic and status.
// Never change this file once shipped; a fix is a new migration.
//
// Safe to run twice: only entries with "file" and jobs with "batch", a file or no kind are changed.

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

// material.json: "file" becomes "files". Returns the ids of the entries (to know which jobs have one) and how many changed.
async function entryFiles(folder: string): Promise<{ ids: Set<string>; changed: number }> {
  const file = path.join(folder, 'material.json');
  const list = await readJson<unknown>(file, null);
  if (!Array.isArray(list)) return { ids: new Set(), changed: 0 }; // missing or broken: nothing to do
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

// inbox/*.json: no batch any more, a kind for every job, and material jobs with an entry keep no file of their own.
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
    if (!isItem(job)) continue; // broken: left alone (the app leaves it out when reading)
    let any = false;
    if ('batch' in job) {
      delete job.batch;
      any = true;
    }
    if (typeof job.kind !== 'string') {
      job.kind = job.file || job.text ? 'material' : 'exercises';
      any = true;
    }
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
