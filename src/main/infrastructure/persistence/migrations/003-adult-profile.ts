// v2 → v3: Adults learn with one profile of their own, saved as settings.json → adultProfile.
// Before (up to 1.0.0-alpha.4) adults made their profiles on the welcome page. A folder used by adults
// keeps the one used last (newest lastDay, else the oldest): its plan, material and history stay where they are.
// Other profiles stay in their folders untouched: in the kids mode they show up as kids again.
// Shipped with 1.0.0-alpha.5. Never change this file; a fix is a new migration.
//
// Safe to run twice: a settings.json that already names the profile is left as it is.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

async function lastUsedProfile(home: string): Promise<string | null> {
  let names: string[] = [];
  try {
    names = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
  } catch {
    return null;
  }
  const found: { id: string; lastDay: string; created: string }[] = [];
  for (const id of names) {
    const p = await readJson<Record<string, unknown> | null>(path.join(home, 'kids', id, 'profile.json'), null);
    if (p && typeof p === 'object')
      found.push({
        id,
        lastDay: typeof p.lastDay === 'string' ? p.lastDay : '',
        created: typeof p.created === 'string' ? p.created : '',
      });
  }
  // Practised last comes first. Without practice: the oldest. Missing dates go last.
  const later = (a: string, b: string) => (a && b ? b.localeCompare(a) : a ? -1 : b ? 1 : 0);
  const earlier = (a: string, b: string) => (a && b ? a.localeCompare(b) : a ? -1 : b ? 1 : 0);
  found.sort((a, b) => later(a.lastDay, b.lastDay) || earlier(a.created, b.created) || a.id.localeCompare(b.id));
  return found[0]?.id ?? null;
}

export const adultProfile: Migration = {
  version: 3,
  name: 'settings.json names the profile adults learn with',
  async run({ home, log }) {
    const file = path.join(home, 'settings.json');
    const raw = await readJson<unknown>(file, null);
    const settings = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
    if (settings.mode !== 'adults' || typeof settings.adultProfile === 'string') return; // kids, a new folder, or done already
    const id = await lastUsedProfile(home);
    if (!id) return; // no profile yet: the app makes kids/default when it needs one
    await writeJson(file, { ...settings, adultProfile: id });
    log('settings.json: adultProfile ' + id);
  },
};
