// storage.ts – The memory of the app.
//
// Everything Ibis Tutor remembers is stored as plain files in ~/.ibis-tutor (older versions: ~/.ibis-studio).
// You can open, back up or track them with git at any time (just like Magpie does).
//
//   ~/.ibis-tutor/
//   ├─ version.json              format of the folder and the migrations that ran (see migrations/)
//   ├─ backups/                  a copy of the folder from before the last migrations
//   ├─ parents.json              parents' password (only its "fingerprint", see password.js)
//   ├─ settings.json             for kids or adults (mode), Claude model (see settings.ts)
//   ├─ deleted/                  profiles the parents deleted (kept, so nothing is lost by mistake)
//   ├─ claude-plugin/            skills for Claude Code (copied in at every start, see plugin.ts)
//   └─ kids/<id>/
//      ├─ profile.json           nickname, picture, class, stars …
//      ├─ subjects.json          subjects with level and stumbling blocks
//      ├─ topics.json            topics of the subjects (e.g. "Dezimalzahlen"); material, words and tasks have a topicId
//      ├─ appointments.json      exams and homework
//      ├─ flashcards.json        which box of the flashcard system each word is in
//      ├─ words.json             words from uploaded material (after parents approved)
//      ├─ tasks.json             exercises Claude made (after parents approved)
//      ├─ goals.json             learning goals (exams and topics)
//      ├─ plan.json              the steps of the plan, with status and results
//      ├─ days.json              how much time the kid has on single days (0 = none)
//      ├─ material.json          what was uploaded (photos, PDFs, texts) and its job (the job knows subject, topic, status)
//      ├─ journal.jsonl          Ibis' notes, one per conversation (its memory)
//      ├─ events.jsonl           things that happened that Ibis has not heard about yet
//      ├─ events.taking.jsonl    events being handed to Ibis right now (left only by a crash, read next time)
//      ├─ sessions/              every practice session as its own file
//      ├─ material/              uploaded photos and PDFs
//      ├─ inbox/                 results from Claude waiting for approval
//      ├─ tutor/current.json     a practice with Ibis that is running right now
//      ├─ tutor/alone.json       a practice alone (Practice page) that is running right now
//      ├─ tutor/talk.jsonl       what was said in a talk since Ibis' last note (see ibis/transcript.ts)
//      └─ worksheets/            worksheets: <id>.json (tasks), <id>.pdf, and the scan when it came back

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { today } from '../../../shared/contracts/dates.ts';
import type { KidFileName, KidFiles } from '../../../shared/contracts/kidFiles.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Profile, Session } from '../../domain/kids/types.ts';
import { Progress } from '../../domain/progress/Progress.ts';
import { resolveHome } from './location.ts';
import { normalizeKidFile } from './normalize.ts';

// Where the data folder is: IBIS_HOME (for tests: IBIS_HOME=/tmp/test npm start), the folder the parents
// chose in the settings, or ~/.ibis-tutor (see location.ts). Read once at the start.
export const HOME_CHOICE = resolveHome();
export const HOME = HOME_CHOICE.home;
// Where versions before 1.0.0-alpha.3 kept the data. Migration v1 moves it to HOME (only into the default folder).
export const LEGACY_HOME: string | null =
  HOME_CHOICE.source === 'default' ? path.join(os.homedir(), '.ibis-studio') : null;

// The user interface may only read these files. This protects against tricks like "../../secret".
// It never writes a file: every change goes through a checked function in the engine room, which reads
// the file fresh under its lock. A page writing a whole file from what it loaded earlier would undo
// what Ibis or a job changed meanwhile.
const ALLOWED_FILES: KidFileName[] = [
  'profile.json',
  'subjects.json',
  'appointments.json',
  'flashcards.json',
  'words.json',
  'tasks.json',
  'goals.json',
  'plan.json',
  'material.json',
  'days.json',
  'topics.json',
];

// One change at a time for the same key: two changes at once would read the same old file and lose one.
const locks = new Map<string, Promise<unknown>>();
export function locked<T>(key: string, work: () => Promise<T>): Promise<T> {
  const run = (locks.get(key) ?? Promise.resolve()).then(work, work);
  const tail = run.catch(() => {});
  locks.set(key, tail);
  void tail.then(() => {
    if (locks.get(key) === tail) locks.delete(key);
  });
  return run;
}

// Every file belongs to exactly one lock. Whoever changes a file reads it, changes it and writes it
// under that lock, so no two changes ever overwrite each other:
//   content (practiceLock)  subjects, topics, words, tasks, flashcards, material.json, inbox/ jobs
//   plan (UnitOfWork)        goals, plan, appointments, days, worksheets/<id>.json (every command takes it)
//   profile (kid/profile)    profile.json (stars, streak, name …); a practice that ends takes it last
//   running practice         tutor/alone.json, tutor/current.json (in memory, the file is the copy for a crash)
//   events (eventFile.ts)    events.jsonl, events.taking.jsonl; innermost: no other lock is taken while holding it
// The locks are not re-entrant: a function that holds one calls only the «…Now» versions.
// Holding two: always content before plan (a topic merge moves goals and steps along), never the other way, and
// the profile last (nothing that holds it takes another one).
export const practiceLock = (kidId: string) => kidId + '/decide';
export const profileLock = (kidId: string) => kidId + '/profile';
export const planLock = (kidId: string) => kidId + '/plan';
export const eventsLock = (kidId: string) => kidId + '/events';

// A kid id only contains lowercase letters, digits and dashes.
export function checkId(id: unknown): string {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id)) throw new Error('Invalid id: ' + id);
  return id;
}

export const kidFolder = (id: string): string => path.join(HOME, 'kids', checkId(id));

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback; // file does not exist yet
  }
}

// Temporary files of writes the app did not finish (killed, power cut): removed at start, before anything writes.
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
      await fs.rm(path.join(dir, n), { force: true }).catch(() => {});
      removed++;
    }
  }
  return removed;
}

// Writes wait until the data is on the disk (fsync). IBIS_FSYNC=off skips that, only for the test run (npm test):
// thousands of writes in parallel test processes would be ten times slower.
export const FSYNC = process.env.IBIS_FSYNC !== 'off';

let tempCount = 0;
export async function writeJson(file: string, content: unknown): Promise<void> {
  await writeFileAtomic(file, JSON.stringify(content, null, 2));
}

// Writes a temporary file, flushes it to the disk, then renames it. That way a crash or power cut leaves
// either the old or the new file, never a half written one.
// Its own name per write: two writes of the same file never share a half written temporary file.
export async function writeFileAtomic(file: string, data: string): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}-${++tempCount}.tmp`;
  try {
    await fs.writeFile(temp, data, { encoding: 'utf8', flush: FSYNC });
    await fs.rename(temp, file);
  } catch (e) {
    await fs.rm(temp, { force: true }).catch(() => {}); // a failed write leaves no temporary file behind
    throw e;
  }
  await syncFolder(path.dirname(file));
}

// Adds text to the end of a file and flushes it to the disk before it returns.
export async function appendDurable(file: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.appendFile(file, text, { encoding: 'utf8', flush: FSYNC });
}

// Makes a rename in the folder survive a power cut. Best effort: some systems (Windows) cannot do it.
export async function syncFolder(dir: string): Promise<void> {
  if (!FSYNC) return;
  let handle: fs.FileHandle | undefined;
  try {
    handle = await fs.open(dir, 'r');
    await handle.sync();
  } catch {
    /* not supported here */
  } finally {
    await handle?.close().catch(() => {});
  }
}

export async function readKidFile<N extends KidFileName>(
  id: string,
  name: N,
  fallback: KidFiles[N],
): Promise<KidFiles[N]> {
  if (!ALLOWED_FILES.includes(name)) throw new Error('File not allowed: ' + name);
  return normalizeKidFile(name, await readJson<unknown>(path.join(kidFolder(id), name), fallback), fallback); // see shared/normalize.ts
}

export async function writeKidFile<N extends KidFileName>(id: string, name: N, content: KidFiles[N]): Promise<void> {
  if (!ALLOWED_FILES.includes(name)) throw new Error('File not allowed: ' + name);
  await writeJson(path.join(kidFolder(id), name), content);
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

// Deleting a profile moves its folder to deleted/, so a mistake can be undone by moving it back.
export async function deleteKid(id: string): Promise<string> {
  const from = kidFolder(id);
  await fs.access(from); // throws when the kid does not exist
  const to = path.join(HOME, 'deleted', id + '-' + new Date().toISOString().replace(/[:.]/g, '-'));
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.rename(from, to);
  return to;
}

// One file per practice session, named after the time it was saved.
// Returns the file name, e.g. "2026-12-01T16-30-00-000Z.json".
let lastName = '';
export async function saveSession(id: string, session: Session): Promise<string> {
  let name = new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  if (name <= lastName) name = lastName.replace(/\.json$/, '') + '-1.json'; // two sessions in the same millisecond
  lastName = name;
  await writeJson(path.join(kidFolder(id), 'sessions', name), session);
  return name;
}

export const sessionPath = (id: string, name: string) => {
  if (!/^[\w.-]+\.json$/.test(name)) throw new Error('Invalid session file');
  return path.join(kidFolder(id), 'sessions', name);
};

// Save a session and update stars, the streak (days in a row) and badges. Returns the new profile.
export async function recordSession(id: string, session: Session): Promise<Profile> {
  return (await recordSessionFile(id, session)).profile;
}

export async function recordSessionFile(id: string, session: Session): Promise<{ profile: Profile; file: string }> {
  const file = await saveSession(id, session);
  return { profile: await addStars(id, session), file };
}

// Stars, the streak (days in a row) and badges for a saved session.
export function addStars(id: string, session: Pick<Session, 'stars' | 'total' | 'correct'>): Promise<Profile> {
  return locked(profileLock(id), () => addStarsNow(id, session));
}

async function addStarsNow(id: string, session: Pick<Session, 'stars' | 'total' | 'correct'>): Promise<Profile> {
  const p = await readKidFile(id, 'profile.json', null as unknown as Profile);
  if (!p) throw new KidError('Kind nicht gefunden');
  Progress.restore(id, p).record(session, today());
  await writeKidFile(id, 'profile.json', p);
  return p;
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
