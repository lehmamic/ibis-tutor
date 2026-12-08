// plugin.test.ts – The skills are copied into the data folder at start, only when something changed (src/main/plugin.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { adaptSkill, installPlugin, requirementFiles, scriptSkills } from "../src/main/plugin.ts";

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
  // The hash follows the copy: a change in the skipped .venv does not copy again, a change in our own agents/ folder does.
  const stamp = () => fs.readFile(path.join(target, ".installed"), "utf8");
  const before = await stamp();
  await fs.writeFile(path.join(repo2, ".agents/skills/math/.venv/bin/python3"), "changed");
  await installPlugin(repo2, home, venv);
  assert.equal(await stamp(), before);
  await fs.mkdir(path.join(repo2, "claude-plugin/agents"), { recursive: true });
  await fs.writeFile(path.join(repo2, "claude-plugin/agents/helper.md"), "new");
  await installPlugin(repo2, home, venv);
  assert.notEqual(await stamp(), before);
  await fs.access(path.join(target, "agents/helper.md"));
});

test("the copy is only made again when something changed or is missing", async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-plugin-"));
  const target = await installPlugin(repo, home, null);
  const marker = path.join(target, "skills/companion/marker.txt");

  await installPlugin(repo, home, null);
  const stamp = await fs.readFile(path.join(target, ".installed"), "utf8");
  await installPlugin(repo, home, null);
  assert.equal(await fs.readFile(path.join(target, ".installed"), "utf8"), stamp); // nothing changed: the copy stayed

  await fs.writeFile(marker, "x"); // a file changed in the copy (iCloud, by hand): copied again
  await installPlugin(repo, home, null);
  await assert.rejects(fs.access(marker));

  await fs.rm(path.join(target, "skills/teach/SKILL.md"));
  await installPlugin(repo, home, null);
  await assert.rejects(fs.access(marker)); // a SKILL.md was missing: copied again
  await fs.access(path.join(target, "skills/teach/SKILL.md"));

  await fs.writeFile(marker, "x");
  await installPlugin(repo, home, path.join(home, "python"));
  await assert.rejects(fs.access(marker)); // another Python folder: copied again (the .venv links change)

  await fs.writeFile(marker, "x");
  await fs.rm(path.join(target, "skills/solve-math-rigorously/.venv")); // a sync service dropped the link
  await installPlugin(repo, home, path.join(home, "python"));
  await assert.rejects(fs.access(marker)); // the link was missing: copied again
  assert.ok((await fs.lstat(path.join(target, "skills/solve-math-rigorously/.venv"))).isSymbolicLink());

  await fs.writeFile(marker, "x");
  await fs.writeFile(path.join(target, ".installed"), "old");
  await installPlugin(repo, home, path.join(home, "python"));
  await assert.rejects(fs.access(marker)); // another hash (new app version, npx skills update): copied again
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
    await assert.rejects(fs.access(path.join(target, ".installed"))); // no stamp: the next start tries the link again
  } finally {
    (fs as { symlink: typeof fs.symlink }).symlink = realSymlink;
  }
});
