// plugin.ts – Ibis Tutor brings its own skills for Claude Code.
//
// Our own skills live in the folder claude-plugin/ of this project (a Claude Code plugin called "ibis").
// Skills other people wrote live in .agents/skills/. They come from `npx skills add` and are updated
// with `npx skills update` (the sources are in skills-lock.json), so we never change those files.
// At start we copy both into the data folder and give that folder to every Claude job with
// --plugin-dir. So Claude always has the skills that fit this version of the app, and nothing
// has to be installed on the computer (same idea as Magpie).
//   ibis:material               read photos and PDFs, make exercises
//   ibis:practice-session       lead a practice session through the ibis MCP tools
//   ibis:teach                  how to teach (retrieval, spacing, zone of proximal development)   from .agents/skills
//   ibis:solve-math-rigorously  solve and check maths, child-friendly explanations                from .agents/skills
//
// The copy is only made again when something changed: a hash of all skill files (and of the way we adapt
// them) is kept in the file .installed. A different hash, or a missing SKILL.md, means: copy again.
// A skill with Python scripts gets a link «.venv» to the app's own Python folder (tools.ts sets it up),
// so the commands in the skill (`.venv/bin/python3 scripts/…`) work as they are written.

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

let installed: string | null = null;
let withScripts: string[] = []; // skill folders (in the copy) that have Python scripts

// Raise this when the way we adapt the skills changes: the copy is made again even if no file changed.
const ADAPT_VERSION = 1;
const STAMP = ".installed";

// Lines in a skill's front matter that would stop Claude from loading the skill by itself.
const DROP_FRONT_MATTER = /^(disable-model-invocation|argument-hint):.*\n/gm;
// Folders of other people's skills that are not copied: settings for other AI tools, and a Python folder someone
// made in the repository with the skill's own bootstrap_env.sh (the copy gets a link to the app's Python instead).
const SKIP_FOLDERS = new Set(["agents", ".venv"]);

// Makes a SKILL.md from another person fit Ibis: Claude may load it by itself.
export function adaptSkill(text: string): string {
  const m = /^---\n[\s\S]*?\n---\n/.exec(text);
  if (!m) return text;
  return m[0].replace(DROP_FRONT_MATTER, "") + text.slice(m[0].length);
}

type Source = { ours: string; others: string };

// Left out of another person's skill: the path inside the skill starts with a folder in SKIP_FOLDERS.
// The copy and the hash both use this rule.
const skipped = (insideSkill: string) => SKIP_FOLDERS.has(insideSkill.split(path.sep)[0]);

// All files below a folder, as paths relative to it, sorted (the same order on every computer).
// skip: folders (relative paths) not to go into.
async function filesIn(dir: string, skip: (rel: string) => boolean = () => false, base = dir): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const out: string[] = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (!skip(path.relative(base, full))) out.push(...await filesIn(full, skip, base)); }
    else if (e.isFile()) out.push(path.relative(base, full));
  }
  return out.sort();
}

async function skillNames(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

// The hash of everything that ends up in the copy.
async function sourceHash(src: Source, venv: string | null): Promise<string> {
  const hash = createHash("sha256");
  hash.update(`adapt ${ADAPT_VERSION}\0venv ${venv ?? ""}\0`);
  for (const [name, dir] of [["ours", src.ours], ["others", src.others]] as const) {
    // In other people's skills (others/<skill>/…) the same folders as in the copy are left out.
    const skip = name === "ours" ? undefined : (rel: string) => skipped(rel.split(path.sep).slice(1).join(path.sep));
    for (const file of await filesIn(dir, skip)) hash.update(`${name}/${file}\0`).update(await fs.readFile(path.join(dir, file))).update("\0");
  }
  return hash.digest("hex");
}

const isLink = (file: string) => fs.lstat(file).then((st) => st.isSymbolicLink(), () => false);

// A hash of the files in the copy itself: a file that was changed or lost there (iCloud, tidying by hand) is noticed.
async function copyHash(target: string): Promise<string> {
  const hash = createHash("sha256");
  for (const file of await filesIn(target)) if (file !== STAMP) hash.update(`${file}\0`).update(await fs.readFile(path.join(target, file))).update("\0");
  return hash.digest("hex");
}

// The copy is complete: the stamp matches the sources and the copy as it is now, and (with a venv) every skill
// with scripts still has its .venv link (a sync service like iCloud may drop links).
async function upToDate(src: Source, target: string, hash: string, venv: string | null): Promise<boolean> {
  const stamp = await fs.readFile(path.join(target, STAMP), "utf8").catch(() => null);
  const [source, copy] = (stamp ?? "").trim().split("\n");
  if (source !== hash || copy !== await copyHash(target)) return false;
  const names = [...await skillNames(path.join(src.ours, "skills")), ...await skillNames(src.others)];
  for (const name of names) {
    try { await fs.access(path.join(target, "skills", name, "SKILL.md")); } catch { return false; }
  }
  if (venv) {
    for (const name of await skillNames(src.others)) {
      const dir = path.join(target, "skills", name);
      if (await exists(path.join(dir, "scripts")) && !(await isLink(path.join(dir, ".venv")))) return false;
    }
  }
  return true;
}

// Returns false when a .venv link could not be made (a drive without links): then the stamp is not written,
// so the next start tries again (e.g. after the data folder moved to a normal drive).
async function copyOtherSkills(from: string, to: string, venv: string | null): Promise<boolean> {
  let linked = true;
  for (const name of await skillNames(from)) {
    const src = path.join(from, name);
    const dest = path.join(to, name);
    await fs.cp(src, dest, {
      recursive: true,
      filter: (file) => !skipped(path.relative(src, file)),
    });
    const skillFile = path.join(dest, "SKILL.md");
    const text = await fs.readFile(skillFile, "utf8").catch(() => null);
    if (text !== null) await fs.writeFile(skillFile, adaptSkill(text));
    if (venv && await exists(path.join(dest, "scripts"))) {
      await fs.rm(path.join(dest, ".venv"), { recursive: true, force: true });
      // A drive without links (exFAT, some network shares): the skill works, just without its scripts.
      await fs.symlink(venv, path.join(dest, ".venv"), "dir").catch(() => { linked = false; });
    }
  }
  return linked;
}

const exists = (file: string) => fs.access(file).then(() => true, () => false);

// Skill folders in the copy that have Python scripts and the link «.venv» (it may point to a venv that is not made yet).
async function findScriptSkills(skills: string): Promise<string[]> {
  const out: string[] = [];
  for (const name of await skillNames(skills)) {
    const dir = path.join(skills, name);
    if (await isLink(path.join(dir, ".venv")) && await exists(path.join(dir, "scripts"))) out.push(dir);
  }
  return out;
}

// venv: the app's own Python folder for the skills' scripts (it may not exist yet). null: no link.
export async function installPlugin(appRoot: string, home: string, venv: string | null = null): Promise<string> {
  const src: Source = { ours: path.join(appRoot, "claude-plugin"), others: path.join(appRoot, ".agents", "skills") };
  const target = path.join(home, "claude-plugin");
  const hash = await sourceHash(src, venv);
  if (!(await upToDate(src, target, hash, venv))) {
    await fs.rm(target, { recursive: true, force: true }); // old skills must not stay behind
    await fs.cp(src.ours, target, { recursive: true });
    const linked = await copyOtherSkills(src.others, path.join(target, "skills"), venv);
    if (linked) await fs.writeFile(path.join(target, STAMP), `${hash}\n${await copyHash(target)}`); // last: a copy that stopped halfway is made again
  }
  await fs.rm(path.join(home, ".claude", "skills"), { recursive: true, force: true }); // where older versions put the skills
  withScripts = await findScriptSkills(path.join(target, "skills"));
  installed = target;
  return target;
}

// The folder Claude gets with --plugin-dir, or null if the copy failed.
export const pluginDir = (): string | null => installed;
// Skill folders with Python scripts (in the copy). Each has «.venv» pointing to the app's Python folder.
export const scriptSkills = (): string[] => withScripts;
// The requirements.txt of these skills: what the app's Python folder must have.
export async function requirementFiles(): Promise<string[]> {
  const files: string[] = [];
  for (const dir of withScripts) {
    const file = path.join(dir, "scripts", "requirements.txt");
    if (await exists(file)) files.push(file);
  }
  return files;
}
