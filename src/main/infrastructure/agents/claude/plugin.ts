import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { appLogger } from '../../system/SwitchableLogger.ts';

let installed: string | null = null;
let withScripts: string[] = [];

// Why: these lines would stop Claude from loading the skill by itself.
const DROP_FRONT_MATTER = /^(disable-model-invocation|argument-hint):.*\n/gm;
// Why: agents/ holds settings for other AI tools; a .venv made by the skill's bootstrap_env.sh is replaced by a link
// to the app's Python.
const SKIP_FOLDERS = new Set(['agents', '.venv']);

export function adaptSkill(text: string): string {
  const m = /^---\n[\s\S]*?\n---\n/.exec(text);
  if (!m) return text;
  return m[0].replace(DROP_FRONT_MATTER, '') + text.slice(m[0].length);
}

type Source = { ours: string; others: string };

const skipped = (insideSkill: string) => SKIP_FOLDERS.has(insideSkill.split(path.sep)[0]);

async function skillNames(dir: string): Promise<string[]> {
  // Why silent: a missing skills folder simply has no skills.
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

const isLink = (file: string) =>
  fs.lstat(file).then(
    (st) => st.isSymbolicLink(),
    () => false,
  );

async function copyOtherSkills(from: string, to: string, venv: string | null): Promise<void> {
  for (const name of await skillNames(from)) {
    const src = path.join(from, name);
    const dest = path.join(to, name);
    await fs.cp(src, dest, {
      recursive: true,
      filter: (file) => !skipped(path.relative(src, file)),
    });
    const skillFile = path.join(dest, 'SKILL.md');
    // Why silent: a folder without SKILL.md is copied as it is.
    const text = await fs.readFile(skillFile, 'utf8').catch(() => null);
    if (text !== null) await fs.writeFile(skillFile, adaptSkill(text));
    if (venv && (await exists(path.join(dest, 'scripts')))) {
      // Why: a drive without links (exFAT, some network shares) keeps the skill, just without its scripts.
      await fs
        .symlink(venv, path.join(dest, '.venv'), 'dir')
        .catch((e) => appLogger.warn('setup', 'plugin.venvLink.failed', { skill: name }, e));
    }
  }
}

const exists = (file: string) =>
  fs.access(file).then(
    () => true,
    () => false,
  );

async function findScriptSkills(skills: string): Promise<string[]> {
  const out: string[] = [];
  for (const name of await skillNames(skills)) {
    const dir = path.join(skills, name);
    if ((await isLink(path.join(dir, '.venv'))) && (await exists(path.join(dir, 'scripts')))) out.push(dir);
  }
  return out;
}

const STAMP = '.install.json';

type FileState = { size: number; mtimeMs: number };
type Stamp = { appVersion: string; venv: string | null; hash: string; files: Record<string, FileState> };

async function filesBelow(dir: string, skip: (relative: string) => boolean = () => false): Promise<string[]> {
  const out: string[] = [];
  const walk = async (relative: string): Promise<void> => {
    // Why silent: a missing folder simply has no files.
    const entries = await fs.readdir(path.join(dir, relative), { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const inner = path.join(relative, entry.name);
      if (skip(inner)) continue;
      if (entry.isDirectory()) await walk(inner);
      else out.push(inner);
    }
  };
  await walk('');
  return out.sort();
}

async function sourceHash(src: Source): Promise<string> {
  const hash = createHash('sha256');
  const add = async (root: string, files: string[]) => {
    for (const file of files)
      hash
        .update(file)
        .update('\0')
        .update(await fs.readFile(path.join(root, file)));
  };
  await add(src.ours, await filesBelow(src.ours));
  for (const name of await skillNames(src.others)) {
    const skill = path.join(src.others, name);
    hash.update(`others/${name}\0`);
    await add(skill, await filesBelow(skill, skipped));
  }
  return hash.digest('hex');
}

async function readStamp(target: string): Promise<Stamp | null> {
  // Why silent: a missing or broken stamp only means the plugin is written again.
  const text = await fs.readFile(path.join(target, STAMP), 'utf8').catch(() => null);
  if (text === null) return null;
  try {
    return JSON.parse(text) as Stamp;
  } catch {
    return null;
  }
}

const stateOf = (file: string): Promise<FileState | null> =>
  fs.lstat(file).then(
    (st) => ({ size: st.size, mtimeMs: st.mtimeMs }),
    () => null,
  );

async function unchanged(file: string, expected: FileState): Promise<boolean> {
  const now = await stateOf(file);
  return now !== null && now.size === expected.size && now.mtimeMs === expected.mtimeMs;
}

async function installedFiles(target: string): Promise<Record<string, FileState>> {
  const files: Record<string, FileState> = {};
  for (const file of await filesBelow(target)) {
    const state = await stateOf(path.join(target, file));
    if (state) files[file] = state;
  }
  return files;
}

async function stillInstalled(target: string, wanted: Omit<Stamp, 'files'>): Promise<boolean> {
  const stamp = await readStamp(target);
  if (!stamp || stamp.appVersion !== wanted.appVersion || stamp.venv !== wanted.venv || stamp.hash !== wanted.hash)
    return false;
  const files = stamp.files as unknown;
  if (!files || typeof files !== 'object' || Array.isArray(files)) return false;
  const entries = Object.entries(files as Record<string, FileState>);
  if (entries.length === 0) return false;
  for (const [file, expected] of entries) if (!(await unchanged(path.join(target, file), expected))) return false;
  return true;
}

export type PluginInstall = { target: string; rewritten: boolean };

export async function installPlugin(
  appRoot: string,
  home: string,
  venv: string | null = null,
  appVersion = '',
): Promise<PluginInstall> {
  const src: Source = { ours: path.join(appRoot, 'claude-plugin'), others: path.join(appRoot, '.agents', 'skills') };
  const target = path.join(home, 'claude-plugin');
  const wanted = { appVersion, venv, hash: await sourceHash(src) };
  const rewritten = !(await stillInstalled(target, wanted));
  if (rewritten) {
    // Why: written again when the app version or the skills changed, or a file was lost or changed in the data folder
    // (iCloud, tidying by hand). rm removes a .venv link, never the venv itself.
    await fs.rm(target, { recursive: true, force: true });
    await fs.cp(src.ours, target, { recursive: true });
    await copyOtherSkills(src.others, path.join(target, 'skills'), venv);
    // Why: older versions put the skills there.
    await fs.rm(path.join(home, '.claude', 'skills'), { recursive: true, force: true });
    // Why last: a copy cut off by a crash leaves no valid stamp, so the next start writes it again.
    const stamp: Stamp = { ...wanted, files: await installedFiles(target) };
    await fs.writeFile(path.join(target, STAMP), JSON.stringify(stamp));
  }
  withScripts = await findScriptSkills(path.join(target, 'skills'));
  installed = target;
  return { target, rewritten };
}

export const pluginDir = (): string | null => installed;
export const scriptSkills = (): string[] => withScripts;
export const skillScriptsRoot = (): string | null =>
  installed && withScripts.length ? path.join(installed, 'skills') : null;
export async function requirementFiles(): Promise<string[]> {
  const files: string[] = [];
  for (const dir of withScripts) {
    const file = path.join(dir, 'scripts', 'requirements.txt');
    if (await exists(file)) files.push(file);
  }
  return files;
}
