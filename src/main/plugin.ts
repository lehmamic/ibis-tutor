// plugin.ts – Ibis Tutor brings its own skills for Claude Code.
//
// Our own skills live in the folder claude-plugin/ of this project (a Claude Code plugin called "ibis").
// Skills other people wrote live in .agents/skills/. They come from `npx skills add` and are updated
// with `npx skills update` (the sources are in skills-lock.json), so we never change those files.
// At every start we copy both into the data folder and give that folder to every Claude job with
// --plugin-dir. So Claude always has the skills that fit this version of the app, and nothing
// has to be installed on the computer (same idea as Magpie).
//   ibis:material               read photos and PDFs, make exercises
//   ibis:practice-session       lead a practice session through the ibis MCP tools
//   ibis:teach                  how to teach (retrieval, spacing, zone of proximal development)   from .agents/skills
//   ibis:solve-math-rigorously  solve and check maths, child-friendly explanations                from .agents/skills

import fs from "node:fs/promises";
import path from "node:path";

let installed: string | null = null;

// Folders of other people's skills that Ibis does not use: scripts need a shell (Ibis gives Claude none),
// agents/ holds settings for other AI tools.
const SKIP_FOLDERS = new Set(["scripts", "agents"]);

// Lines in a skill's front matter that would stop Claude from loading the skill by itself.
const DROP_FRONT_MATTER = /^(disable-model-invocation|argument-hint):.*\n/gm;

// Makes a SKILL.md from another person fit Ibis: Claude may load it by itself.
export function adaptSkill(text: string): string {
  const m = /^---\n[\s\S]*?\n---\n/.exec(text);
  if (!m) return text;
  return m[0].replace(DROP_FRONT_MATTER, "") + text.slice(m[0].length);
}

export async function installPlugin(appRoot: string, home: string): Promise<string> {
  const target = path.join(home, "claude-plugin");
  await fs.rm(target, { recursive: true, force: true }); // old skills must not stay behind
  await fs.cp(path.join(appRoot, "claude-plugin"), target, { recursive: true });
  await copyOtherSkills(path.join(appRoot, ".agents", "skills"), path.join(target, "skills"));
  await fs.rm(path.join(home, ".claude", "skills"), { recursive: true, force: true }); // where older versions put the skills
  installed = target;
  return target;
}

async function copyOtherSkills(from: string, to: string): Promise<void> {
  const skills = await fs.readdir(from, { withFileTypes: true }).catch(() => []);
  for (const skill of skills) {
    if (!skill.isDirectory()) continue;
    const src = path.join(from, skill.name);
    const dest = path.join(to, skill.name);
    await fs.cp(src, dest, {
      recursive: true,
      filter: (file) => !SKIP_FOLDERS.has(path.relative(src, file).split(path.sep)[0]),
    });
    const skillFile = path.join(dest, "SKILL.md");
    const text = await fs.readFile(skillFile, "utf8").catch(() => null);
    if (text !== null) await fs.writeFile(skillFile, adaptSkill(text));
  }
}

// The folder Claude gets with --plugin-dir, or null if the copy failed.
export const pluginDir = (): string | null => installed;
