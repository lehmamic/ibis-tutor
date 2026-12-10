// v1 → v2: The app can be used by kids (with a parents' profile and password) or by adults (no password).
// The very first start asks. Folders from before already have a password or kids: they are for kids.
// Shipped with 1.0.0-alpha.4. Never change this file; a fix is a new migration.
//
// Safe to run twice: a settings.json that already has a mode is left as it is.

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
    if (!(await exists(path.join(home, 'parents.json'))) && !(await hasKids(home))) return; // a new folder: the first start asks
    await writeJson(file, { ...settings, mode: 'kids' });
    log('settings.json: mode kids');
  },
};
