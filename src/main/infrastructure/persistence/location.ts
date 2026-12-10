import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { KidError } from '../../domain/KidError.ts';
import { appLogger } from '../system/SwitchableLogger.ts';

export const DEFAULT_HOME = path.join(os.homedir(), '.ibis-tutor');

export function configDir(
  platform: string = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = os.homedir(),
): string {
  if (env.IBIS_CONFIG_DIR && path.isAbsolute(env.IBIS_CONFIG_DIR)) return env.IBIS_CONFIG_DIR;
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Ibis Tutor');
  if (platform === 'win32') return path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Ibis Tutor');
  return path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Ibis Tutor');
}

// Why outside the data folder: the choice of the folder could not be found inside it.
export const LOCATION_FILE = path.join(configDir(), 'location.json');

// Why missing: making a new, empty folder where an unplugged drive should be would look like a first start,
// without the parents' password.
export type HomeChoice = { home: string; source: 'env' | 'chosen' | 'default'; missing?: boolean };

export function resolveHome(env: NodeJS.ProcessEnv = process.env, locationFile: string = LOCATION_FILE): HomeChoice {
  if (env.IBIS_HOME) return { home: env.IBIS_HOME, source: 'env' };
  try {
    const saved = JSON.parse(fsSync.readFileSync(locationFile, 'utf8'));
    if (typeof saved?.home === 'string' && path.isAbsolute(saved.home)) {
      const home = path.normalize(saved.home);
      // Why: a drive that is not mounted often leaves an empty folder behind; without Ibis data it is missing.
      const there = fsSync.existsSync(path.join(home, 'version.json')) || fsSync.existsSync(path.join(home, 'kids'));
      return there ? { home, source: 'chosen' } : { home, source: 'chosen', missing: true };
    }
  } catch {
    /* Why: no file or a broken one means the default folder. */
  }
  return { home: DEFAULT_HOME, source: 'default' };
}

// Why a copy of the password fingerprint here: going back to the default folder when the chosen one is missing
// needs the password, so a kid cannot get past the lock.
export function chosenLock(locationFile: string = LOCATION_FILE): unknown {
  try {
    return JSON.parse(fsSync.readFileSync(locationFile, 'utf8'))?.parents ?? null;
  } catch {
    return null;
  }
}

export async function refreshLock(lock: unknown, locationFile: string = LOCATION_FILE): Promise<void> {
  let saved: Record<string, unknown>;
  try {
    saved = JSON.parse(await fs.readFile(locationFile, 'utf8'));
  } catch {
    return;
  }
  if (!saved || typeof saved !== 'object') return;
  if (lock) saved.parents = lock;
  else delete saved.parents;
  await fs.writeFile(locationFile, JSON.stringify(saved, null, 2));
}

export async function forgetChosenHome(locationFile: string = LOCATION_FILE): Promise<void> {
  await fs.rm(locationFile, { force: true });
}

async function entries(folder: string): Promise<string[] | null> {
  try {
    return await fs.readdir(folder);
  } catch {
    return null;
  }
}

export async function hasIbisData(folder: string): Promise<boolean> {
  const names = await entries(folder);
  return !!names && (names.includes('version.json') || names.includes('kids'));
}

const inside = (child: string, parent: string) => {
  const rel = path.relative(parent, child);
  // Why not startsWith('..'): a folder named "..backup" is inside.
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
};

export type FolderCheck = { path: string; ibisData: boolean };

// Why a sub folder "Ibis Tutor" in a folder with other things in it: our files never mix with other files.
export async function checkTarget(current: string, picked: unknown, confirmed = false): Promise<FolderCheck> {
  if (typeof picked !== 'string' || !path.isAbsolute(picked)) throw new KidError('Bitte wähle einen Ordner.');
  let target = path.normalize(picked);
  const names = await entries(target);
  if (!confirmed && names && names.filter((n) => !n.startsWith('.')).length > 0 && !(await hasIbisData(target)))
    target = path.join(target, 'Ibis Tutor');
  const from = path.normalize(current);
  if (target === from) throw new KidError('Das ist schon der Datenordner.');
  if (inside(target, from) || inside(from, target))
    throw new KidError('Der neue Ordner darf nicht im alten liegen (und umgekehrt).');
  return { path: target, ibisData: await hasIbisData(target) };
}

async function fileList(folder: string, prefix = ''): Promise<Map<string, number>> {
  const list = new Map<string, number>();
  for (const e of await fs.readdir(path.join(folder, prefix), { withFileTypes: true })) {
    const rel = path.join(prefix, e.name);
    if (e.isDirectory()) for (const [k, v] of await fileList(folder, rel)) list.set(k, v);
    else if (e.isFile()) list.set(rel, (await fs.stat(path.join(folder, rel))).size);
  }
  return list;
}

// Why not copied: the skills are made again at every start (plugin.ts), and their «.venv» link would break the copy
// on a drive without links.
const REBUILT = 'claude-plugin';

export async function changeHome(
  current: string,
  picked: unknown,
  mode: 'copy' | 'use',
  locationFile: string = LOCATION_FILE,
  lock: unknown = null,
): Promise<string> {
  const { path: target, ibisData } = await checkTarget(current, picked, true);
  if (mode === 'copy') {
    if (ibisData)
      throw new KidError('Im neuen Ordner liegen schon Ibis-Daten. Verwende ihn so, oder wähle einen leeren Ordner.');
    const before = await fileList(current);
    const existed = (await entries(target)) !== null;
    const already = new Set((await entries(target)) ?? []);
    await fs.mkdir(target, { recursive: true });
    try {
      // Why force: false + errorOnExist: a file that is already there is never overwritten, the copy stops instead.
      // Why entry by entry: the target folder itself may already exist (e.g. with .git in it).
      for (const name of await fs.readdir(current)) {
        if (name.endsWith('.tmp') || name === REBUILT) continue;
        await fs.cp(path.join(current, name), path.join(target, name), {
          recursive: true,
          force: false,
          errorOnExist: true,
          filter: (src) => !src.endsWith('.tmp'),
        });
      }
      const after = await fileList(target);
      for (const [file, size] of before) {
        if (file.endsWith('.tmp') || file.split(path.sep)[0] === REBUILT) continue;
        if (after.get(file) !== size) throw new KidError('Die Kopie ist nicht vollständig: ' + file);
      }
    } catch (e) {
      // Why remove only what we copied: no half copy stays, but what was in the folder before is never touched.
      const cleanupFailed = (err: unknown) => appLogger.warn('storage', 'move.cleanup.failed', {}, err);
      if (!existed) await fs.rm(target, { recursive: true, force: true }).catch(cleanupFailed);
      else
        for (const name of await fs.readdir(current))
          if (!already.has(name))
            await fs.rm(path.join(target, name), { recursive: true, force: true }).catch(cleanupFailed);
      throw e;
    }
  } else {
    // Why kids/: it marks an Ibis data folder, so an empty start is not taken for a missing drive later.
    await fs.mkdir(path.join(target, 'kids'), { recursive: true });
  }
  // Why the probe: a read-only drive would make every save fail later.
  const probe = path.join(target, '.ibis-write-test');
  await fs.writeFile(probe, 'ok');
  await fs.rm(probe, { force: true });
  await fs.mkdir(path.dirname(locationFile), { recursive: true });
  await fs.writeFile(
    locationFile,
    JSON.stringify({ home: target, changed: new Date().toISOString(), ...(lock ? { parents: lock } : {}) }, null, 2),
  );
  return target;
}
