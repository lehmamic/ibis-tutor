// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: only sheets that still have «scan» are changed, and only changed sheets are written.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);

async function migrateKid(folder: string): Promise<number> {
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
    if (!isItem(sheet) || !('scan' in sheet)) continue;
    if (typeof sheet.scan === 'string' && sheet.scan && !Array.isArray(sheet.scans)) sheet.scans = [sheet.scan];
    delete sheet.scan;
    await writeJson(file, sheet);
    changed++;
  }
  return changed;
}

export const sheetPages: Migration = {
  version: 15,
  name: 'a returned worksheet has one photo per page: «scan» becomes the list «scans»',
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    let sheets = 0;
    for (const kid of kids) sheets += await migrateKid(path.join(home, 'kids', kid));
    if (sheets) log(`${sheets} worksheet(s) list their photos per page`);
  },
};
