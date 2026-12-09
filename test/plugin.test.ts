// plugin.test.ts – The skills are copied into the data folder at start, only when something changed (src/main/plugin.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { adaptSkill, installPlugin, requirementFiles, scriptSkills } from "../src/main/infrastructure/claude/plugin.ts";

const repo = path.resolve(import.meta.dirname, "..");

test("adaptSkill lets Claude load a skill by itself", () => {
  const text = "---\nname: teach\ndescription: Teach.\ndisable-model-invocation: true\nargument-hint: \"What?\"\n---\n\nargument-hint: stays in the text\n";
  assert.equal(adaptSkill(text), "---\nname: teach\ndescription: Teach.\n---\n\nargument-hint: stays in the text\n");
  assert.equal(adaptSkill("no front matter"), "no front matter");
});

test("our skills and the skills from npx skills land in one plugin; the math skill keeps its scripts and gets .venv", async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-plugin-"));
  const venv = path.join(home, "python");
  const target = await installPlugin(repo, home, venv);
  const skills = (await fs.readdir(path.join(target, "skills"))).sort();
  for (const name of ["companion", "practice-session", "solve-math-rigorously", "teach"]) assert.ok(skills.includes(name), name);

  const teach = await fs.readFile(path.join(target, "skills/teach/SKILL.md"), "utf8");
  assert.doesNotMatch(teach, /disable-model-invocation/);
  await assert.rejects(fs.access(path.join(target, "skills/teach/agents")));
  await fs.access(path.join(target, "skills/solve-math-rigorously/scripts/math_verify.py"));
  await fs.access(path.join(target, "skills/solve-math-rigorously/LICENSE")); // MIT: the license goes with the copy
  assert.equal(await fs.readlink(path.join(target, "skills/solve-math-rigorously/.venv")), venv);
  await assert.rejects(fs.lstat(path.join(target, "skills/teach/.venv"))); // no scripts, no link

  assert.deepEqual(scriptSkills(), [path.join(target, "skills/solve-math-rigorously")]);
  assert.deepEqual(await requirementFiles(), [path.join(target, "skills/solve-math-rigorously/scripts/requirements.txt")]);

  // The files from npx skills stay as they are, so `npx skills update` sees no changes.
  assert.match(await fs.readFile(path.join(repo, ".agents/skills/teach/SKILL.md"), "utf8"), /disable-model-invocation/);
});

test("a .venv in the repository (from the skill's bootstrap_env.sh) is not copied and does not break the link", async () => {
  const repo2 = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-repo-"));
  await fs.mkdir(path.join(repo2, "claude-plugin/skills/companion"), { recursive: true });
  await fs.writeFile(path.join(repo2, "claude-plugin/skills/companion/SKILL.md"), "---\nname: companion\n---\n");
  await fs.mkdir(path.join(repo2, ".agents/skills/math/scripts"), { recursive: true });
  await fs.mkdir(path.join(repo2, ".agents/skills/math/.venv/bin"), { recursive: true });
  await fs.writeFile(path.join(repo2, ".agents/skills/math/SKILL.md"), "---\nname: math\n---\n");
  await fs.writeFile(path.join(repo2, ".agents/skills/math/.venv/bin/python3"), "");
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-plugin-"));
  const venv = path.join(home, "python");
  const target = await installPlugin(repo2, home, venv);
  assert.equal(await fs.readlink(path.join(target, "skills/math/.venv")), venv);
  await fs.access(path.join(target, "skills/companion/SKILL.md"));
  await fs.access(path.join(repo2, ".agents/skills/math/.venv/bin/python3")); // the repository's own .venv stays as it is
});

test("the copy is made again at every start: changed or lost files are back, old files are gone", async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-plugin-"));
  const venv = path.join(home, "python");
  const target = await installPlugin(repo, home, venv);
  const marker = path.join(target, "skills/companion/marker.txt");
  await fs.writeFile(marker, "x");
  await fs.rm(path.join(target, "skills/teach/SKILL.md"));
  await fs.rm(path.join(target, "skills/solve-math-rigorously/.venv")); // a sync service dropped the link
  await installPlugin(repo, home, venv);
  await assert.rejects(fs.access(marker));
  await fs.access(path.join(target, "skills/teach/SKILL.md"));
  assert.equal(await fs.readlink(path.join(target, "skills/solve-math-rigorously/.venv")), venv);
  await fs.mkdir(venv, { recursive: true });
  await fs.writeFile(path.join(venv, "keep.txt"), "x");
  await installPlugin(repo, home, venv);
  await fs.access(path.join(venv, "keep.txt")); // removing the old copy removes the link, never the Python folder
});

test("a drive without links: the skills are still copied, the script skill just has no scripts for Claude", async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-plugin-"));
  const realSymlink = fs.symlink;
  (fs as { symlink: typeof fs.symlink }).symlink = async () => { throw Object.assign(new Error("not supported"), { code: "ENOTSUP" }); };
  try {
    const target = await installPlugin(repo, home, path.join(home, "python"));
    await fs.access(path.join(target, "skills/companion/SKILL.md"));
    await fs.access(path.join(target, "skills/solve-math-rigorously/SKILL.md"));
    assert.deepEqual(scriptSkills(), []);
  } finally {
    (fs as { symlink: typeof fs.symlink }).symlink = realSymlink;
  }
});
