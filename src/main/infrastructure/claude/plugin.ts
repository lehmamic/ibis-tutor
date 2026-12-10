import fs from 'node:fs/promises';
import path from 'node:path';

import { appLogger } from '../system/SwitchableLogger.ts';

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

export async function installPlugin(appRoot: string, home: string, venv: string | null = null): Promise<string> {
  const src: Source = { ours: path.join(appRoot, 'claude-plugin'), others: path.join(appRoot, '.agents', 'skills') };
  const target = path.join(home, 'claude-plugin');
  // Why: copied fresh at every start so it fits this app version and a file changed or lost in the data folder
  // (iCloud, tidying by hand) comes back. rm removes a .venv link, never the venv itself.
  await fs.rm(target, { recursive: true, force: true });
  await fs.cp(src.ours, target, { recursive: true });
  await copyOtherSkills(src.others, path.join(target, 'skills'), venv);
  // Why: older versions put the skills there.
  await fs.rm(path.join(home, '.claude', 'skills'), { recursive: true, force: true });
  withScripts = await findScriptSkills(path.join(target, 'skills'));
  installed = target;
  return target;
}

export const pluginDir = (): string | null => installed;
export const scriptSkills = (): string[] => withScripts;
export async function requirementFiles(): Promise<string[]> {
  const files: string[] = [];
  for (const dir of withScripts) {
    const file = path.join(dir, 'scripts', 'requirements.txt');
    if (await exists(file)) files.push(file);
  }
  return files;
}
