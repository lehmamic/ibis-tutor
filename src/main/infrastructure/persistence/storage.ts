import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { KidFileName, KidFiles } from '../../../shared/contracts/kidFiles.ts';
import type { Profile, Session } from '../../domain/kids/types.ts';
import { appLogger } from '../system/SwitchableLogger.ts';
import { noteFileRead, noteFileWritten } from '../system/toolTrace.ts';
import { resolveHome } from './location.ts';
import { normalizeKidFile } from './normalize.ts';

export const HOME_CHOICE = resolveHome();
export const HOME = HOME_CHOICE.home;
export const LEGACY_HOME: string | null =
  HOME_CHOICE.source === 'default' ? path.join(os.homedir(), '.ibis-studio') : null;

// Why a fixed list: it protects against tricks like "../../secret". Why the UI never writes: a page writing a whole
// file from what it loaded earlier would undo what Ibis or a job changed meanwhile.
// Why a record: a new KidFileName that is missing here fails the type check instead of every read at run time.
const KNOWN_FILES: Record<KidFileName, true> = {
  'profile.json': true,
  'subjects.json': true,
  'appointments.json': true,
  'learning.json': true,
  'words.json': true,
  'tasks.json': true,
  'goals.json': true,
  'plan.json': true,
  'material.json': true,
  'days.json': true,
  'topics.json': true,
  'missions.json': true,
  'glossary.json': true,
  'sources.json': true,
  'notes.json': true,
  'records.json': true,
  'ratings.json': true,
  'lessons.json': true,
  'references.json': true,
  'avatars.json': true,
};
const ALLOWED_FILES = Object.keys(KNOWN_FILES) as KidFileName[];

// Why: two changes at once would read the same old file, and one of them would be lost.
const locks = new Map<string, Promise<unknown>>();
export function locked<T>(key: string, work: () => Promise<T>): Promise<T> {
  const run = (locks.get(key) ?? Promise.resolve()).then(work, work);
  // Why silent: the caller gets `run` and handles its error; the lock only must not stop.
  const tail = run.catch(() => {});
  locks.set(key, tail);
  void tail.then(() => {
    if (locks.get(key) === tail) locks.delete(key);
  });
  return run;
}

// Why: the locks are not re-entrant, so a function that holds one calls only the «…Now» versions. Holding two:
// always content before plan (a topic merge moves goals and steps along) and the profile last, or they deadlock.
export const practiceLock = (kidId: string) => kidId + '/decide';
export const profileLock = (kidId: string) => kidId + '/profile';
export const planLock = (kidId: string) => kidId + '/plan';
export const eventsLock = (kidId: string) => kidId + '/events';

export function checkId(id: unknown): string {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id)) throw new Error('Invalid id: ' + id);
  return id;
}

export const kidFolder = (id: string): string => path.join(HOME, 'kids', checkId(id));

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

// Why at start, before anything writes: a .tmp is left by a write the app did not finish (killed, power cut).
export async function removeLeftoverTemp(kidId: string): Promise<number> {
  const folder = kidFolder(kidId);
  let removed = 0;
  for (const dir of [folder, path.join(folder, 'inbox'), path.join(folder, 'tutor')]) {
    let names: string[];
    try {
      names = await fs.readdir(dir);
    } catch {
      continue;
    }
    for (const n of names.filter((n) => n.endsWith('.tmp'))) {
      try {
        await fs.rm(path.join(dir, n), { force: true });
        removed++;
      } catch (e) {
        appLogger.warn('storage', 'leftoverTemp.notRemoved', { kid: kidId }, e);
      }
    }
  }
  return removed;
}

// Why IBIS_FSYNC=off exists (only for npm test): thousands of fsynced writes in parallel test processes would be
// ten times slower.
export const FSYNC = process.env.IBIS_FSYNC !== 'off';

let tempCount = 0;
export async function writeJson(file: string, content: unknown): Promise<void> {
  await writeFileAtomic(file, JSON.stringify(content, null, 2));
}

// Why temp file, flush, rename: a crash or power cut leaves the old or the new file, never a half written one.
// Why its own temp name per write: two writes of the same file never share a half written temporary file.
export async function writeFileAtomic(
  file: string,
  data: string | Uint8Array,
  folders: 'make' | 'only-last' = 'make',
): Promise<void> {
  if (folders === 'make') await fs.mkdir(path.dirname(file), { recursive: true });
  else
    await fs
      .mkdir(path.dirname(file))
      .catch((e: NodeJS.ErrnoException) => (e.code === 'EEXIST' ? undefined : Promise.reject(e)));
  const temp = `${file}.${process.pid}-${++tempCount}.tmp`;
  try {
    await fs.writeFile(temp, data, { encoding: 'utf8', flush: FSYNC });
    await fs.rename(temp, file);
  } catch (e) {
    // Why silent: the write failed already and that error is thrown; a temp file left behind goes at the next start.
    await fs.rm(temp, { force: true }).catch(() => {});
    throw e;
  }
  await syncFolder(path.dirname(file));
}

export async function appendDurable(file: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.appendFile(file, text, { encoding: 'utf8', flush: FSYNC });
}

export async function syncFolder(dir: string): Promise<void> {
  if (!FSYNC) return;
  let handle: fs.FileHandle | undefined;
  try {
    handle = await fs.open(dir, 'r');
    await handle.sync();
  } catch {
    /* Why: best effort, some systems (Windows) cannot sync a folder. */
  } finally {
    // Why silent: best effort like the sync itself.
    await handle?.close().catch(() => {});
  }
}

export async function readKidFile<N extends KidFileName>(
  id: string,
  name: N,
  fallback: KidFiles[N],
): Promise<KidFiles[N]> {
  if (!ALLOWED_FILES.includes(name)) throw new Error('File not allowed: ' + name);
  noteFileRead(name);
  return normalizeKidFile(name, await readJson<unknown>(path.join(kidFolder(id), name), fallback), fallback);
}

export async function writeKidFile<N extends KidFileName>(id: string, name: N, content: KidFiles[N]): Promise<void> {
  if (!ALLOWED_FILES.includes(name)) throw new Error('File not allowed: ' + name);
  await writeJson(path.join(kidFolder(id), name), content);
  noteFileWritten(name);
}

export async function listKids(): Promise<Profile[]> {
  let folders: string[];
  try {
    folders = await fs.readdir(path.join(HOME, 'kids'));
  } catch {
    return [];
  }
  const kids: Profile[] = [];
  for (const id of folders) {
    if (!/^[a-z0-9-]+$/.test(id)) continue;
    const profile = await readJson<Profile | null>(path.join(HOME, 'kids', id, 'profile.json'), null);
    if (profile) kids.push(profile);
  }
  return kids.sort((a, b) => (a.created || '').localeCompare(b.created || ''));
}

export const kidExists = (id: string): Promise<boolean> =>
  fs.access(path.join(kidFolder(id), 'profile.json')).then(
    () => true,
    () => false,
  );

// Why move instead of delete: a mistake can be undone by moving the folder back.
export async function deleteKid(id: string): Promise<string> {
  const from = kidFolder(id);
  await fs.access(from);
  const to = path.join(HOME, 'deleted', id + '-' + new Date().toISOString().replace(/[:.]/g, '-'));
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.rename(from, to);
  return to;
}

export async function recentSessions(id: string, count = 30): Promise<Session[]> {
  const folder = path.join(kidFolder(id), 'sessions');
  let names: string[];
  try {
    names = (await fs.readdir(folder))
      .filter((n) => n.endsWith('.json'))
      .sort()
      .reverse()
      .slice(0, count);
  } catch {
    return [];
  }
  const list = await Promise.all(names.map((n) => readJson<Session | null>(path.join(folder, n), null)));
  return list.filter((s): s is Session => s !== null);
}
