import fs from 'node:fs/promises';
import path from 'node:path';

import { SCRIPT_NAME, SKILL_NAME } from '../../application/abstractions/ISkillScripts.ts';

export type ResolvedScript = { skill: string; script: string };

// Why silent: a path that does not exist is refused by the caller.
const realOrNull = (p: string) => fs.realpath(p).catch(() => null);

export const scriptRefused = (reason: string): Error => new Error(`Script refused: ${reason}`);

// Why real paths: a link inside scripts/ may point to another script there, never out of it.
export async function resolveScript(skillsRoot: string, skill: string, script: string): Promise<ResolvedScript> {
  if (!SKILL_NAME.test(skill)) throw scriptRefused('the skill is a folder name like solve-math-rigorously.');
  if (!SCRIPT_NAME.test(script)) throw scriptRefused('the script is a file name like math_verify.py.');
  const root = await realOrNull(skillsRoot);
  const skillDir = root && (await realOrNull(path.join(root, skill)));
  if (!root || !skillDir || path.dirname(skillDir) !== root) throw scriptRefused(`there is no skill "${skill}".`);
  const scripts = await realOrNull(path.join(skillDir, 'scripts'));
  if (!scripts || path.dirname(scripts) !== skillDir) throw scriptRefused(`the skill "${skill}" has no scripts.`);
  const file = await realOrNull(path.join(scripts, script));
  if (!file || path.dirname(file) !== scripts || path.extname(file) !== '.py')
    throw scriptRefused(`there is no script "${script}" in the skill "${skill}".`);
  const stat = await fs.stat(file);
  if (!stat.isFile()) throw scriptRefused(`"${script}" is not a file.`);
  return { skill: skillDir, script: file };
}
