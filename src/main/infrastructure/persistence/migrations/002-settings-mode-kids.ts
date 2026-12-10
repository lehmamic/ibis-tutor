// Why never change this file: it shipped with 1.0.0-alpha.4; a fix is a new migration.
// Why safe to run twice: a settings.json that already has a mode is left as it is.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

const exists = (p: string) =>
  fs.access(p).then(
    () => true,
    () => false,
  );

async function hasKids(home: string): Promise<boolean> {
  try {
    return (await fs.readdir(path.join(home, 'kids'))).some((n) => /^[a-z0-9-]+$/.test(n));
  } catch {
    return false;
  }
}

export const settingsModeKids: Migration = {
  version: 2,
  name: "settings.json with mode kids for folders that already have kids or a parents' password",
  async run({ home, log }) {
    const file = path.join(home, 'settings.json');
    const raw = await readJson<unknown>(file, null);
    const settings = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
    if (settings.mode === 'kids' || settings.mode === 'adults') return;
    // Why no mode for a new folder: the first start asks.
    if (!(await exists(path.join(home, 'parents.json'))) && !(await hasKids(home))) return;
    await writeJson(file, { ...settings, mode: 'kids' });
    log('settings.json: mode kids');
  },
};
