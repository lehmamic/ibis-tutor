import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { adaptSkill, installPlugin, requirementFiles, scriptSkills } from './plugin.ts';

const repo = path.resolve(import.meta.dirname, '../../../../..');

test('adaptSkill lets Claude load a skill by itself', () => {
  const text =
    '---\nname: teach\ndescription: Teach.\ndisable-model-invocation: true\nargument-hint: "What?"\n---\n\nargument-hint: stays in the text\n';
  assert.equal(adaptSkill(text), '---\nname: teach\ndescription: Teach.\n---\n\nargument-hint: stays in the text\n');
  assert.equal(adaptSkill('no front matter'), 'no front matter');
});

test('our skills and the skills from npx skills land in one plugin; the math skill keeps its scripts and gets .venv', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
  const venv = path.join(home, 'python');
  const { target } = await installPlugin(repo, home, venv);
  const skills = (await fs.readdir(path.join(target, 'skills'))).sort();
  for (const name of ['companion', 'practice-session', 'solve-math-rigorously', 'teach', 'teach-in-ibis'])
    assert.ok(skills.includes(name), name);

  const teach = await fs.readFile(path.join(target, 'skills/teach/SKILL.md'), 'utf8');
  assert.doesNotMatch(teach, /disable-model-invocation/);
  await assert.rejects(fs.access(path.join(target, 'skills/teach/agents')));
  await fs.access(path.join(target, 'skills/solve-math-rigorously/scripts/math_verify.py'));
  // Why: the MIT license must go with the copy.
  await fs.access(path.join(target, 'skills/solve-math-rigorously/LICENSE'));
  assert.equal(await fs.readlink(path.join(target, 'skills/solve-math-rigorously/.venv')), venv);
  await assert.rejects(fs.lstat(path.join(target, 'skills/teach/.venv')));

  assert.deepEqual(scriptSkills(), [path.join(target, 'skills/solve-math-rigorously')]);
  assert.deepEqual(await requirementFiles(), [
    path.join(target, 'skills/solve-math-rigorously/scripts/requirements.txt'),
  ]);

  // Why: the files from npx skills must stay as they are, so `npx skills update` sees no changes.
  assert.match(await fs.readFile(path.join(repo, '.agents/skills/teach/SKILL.md'), 'utf8'), /disable-model-invocation/);
});

test('every third-party skill is adapted: plain front matter, no agents/, .venv and requirements.txt exactly with scripts/', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
  const { target } = await installPlugin(repo, home, path.join(home, 'python'));
  const present = (file: string) =>
    fs.lstat(file).then(
      () => true,
      () => false,
    );
  const entries = await fs.readdir(path.join(repo, '.agents/skills'), { withFileTypes: true });
  const names = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  assert.ok(names.length > 0);
  for (const name of names) {
    const copy = path.join(target, 'skills', name);
    const text = await fs.readFile(path.join(copy, 'SKILL.md'), 'utf8');
    const frontMatter = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '';
    const keys = [...frontMatter.matchAll(/^([\w-]+):/gm)].map((match) => match[1]).sort();
    assert.deepEqual(keys, ['description', 'name'], `${name}: a new front matter line needs a decision in adaptSkill`);
    assert.match(frontMatter, new RegExp(`^name: "?${name}"?$`, 'm'));
    assert.equal(await present(path.join(copy, 'agents')), false, `${name}: agents/ was copied`);
    const hasScripts = await present(path.join(repo, '.agents/skills', name, 'scripts'));
    assert.equal(await present(path.join(copy, '.venv')), hasScripts, `${name}: .venv`);
    assert.equal(scriptSkills().includes(copy), hasScripts, `${name}: scriptSkills`);
    const requirements = path.join(copy, 'scripts', 'requirements.txt');
    assert.equal((await requirementFiles()).includes(requirements), hasScripts, `${name}: requirements.txt`);
  }
});

test("a .venv in the repository (from the skill's bootstrap_env.sh) is not copied and does not break the link", async () => {
  const repo2 = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-repo-'));
  await fs.mkdir(path.join(repo2, 'claude-plugin/skills/companion'), { recursive: true });
  await fs.writeFile(path.join(repo2, 'claude-plugin/skills/companion/SKILL.md'), '---\nname: companion\n---\n');
  await fs.mkdir(path.join(repo2, '.agents/skills/math/scripts'), { recursive: true });
  await fs.mkdir(path.join(repo2, '.agents/skills/math/.venv/bin'), { recursive: true });
  await fs.writeFile(path.join(repo2, '.agents/skills/math/SKILL.md'), '---\nname: math\n---\n');
  await fs.writeFile(path.join(repo2, '.agents/skills/math/.venv/bin/python3'), '');
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
  const venv = path.join(home, 'python');
  const { target } = await installPlugin(repo2, home, venv);
  assert.equal(await fs.readlink(path.join(target, 'skills/math/.venv')), venv);
  await fs.access(path.join(target, 'skills/companion/SKILL.md'));
  await fs.access(path.join(repo2, '.agents/skills/math/.venv/bin/python3'));
});

test('the copy stays as it is while nothing changed, so a start writes nothing into the data folder', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
  const venv = path.join(home, 'python');
  const first = await installPlugin(repo, home, venv, '1.0.0');
  assert.equal(first.rewritten, true);
  const marker = path.join(first.target, 'skills/companion/marker.txt');
  await fs.writeFile(marker, 'x');
  const again = await installPlugin(repo, home, venv, '1.0.0');
  assert.equal(again.rewritten, false);
  await fs.access(marker);
  assert.deepEqual(scriptSkills(), [path.join(first.target, 'skills/solve-math-rigorously')]);
});

test('the copy is made again after an app update, a new venv or a lost file, and old files are gone then', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
  const venv = path.join(home, 'python');
  const { target } = await installPlugin(repo, home, venv, '1.0.0');
  const marker = path.join(target, 'skills/companion/marker.txt');
  const rewrittenAfter = async (change: () => Promise<unknown>, version = '1.0.0', link = venv) => {
    await fs.writeFile(marker, 'x');
    await change();
    const { rewritten } = await installPlugin(repo, home, link, version);
    assert.equal(rewritten, true);
    await assert.rejects(fs.access(marker));
  };
  await rewrittenAfter(async () => {}, '1.0.1');
  await rewrittenAfter(async () => {}, '1.0.1', path.join(home, 'python2'));
  await rewrittenAfter(() => fs.rm(path.join(target, 'skills/teach/SKILL.md')), '1.0.1', path.join(home, 'python2'));
  await fs.access(path.join(target, 'skills/teach/SKILL.md'));
  await rewrittenAfter(() => fs.rm(path.join(target, 'skills/solve-math-rigorously/.venv')));
  assert.equal(await fs.readlink(path.join(target, 'skills/solve-math-rigorously/.venv')), venv);
  await rewrittenAfter(() => fs.writeFile(path.join(target, '.install.json'), '{broken'));
  await fs.mkdir(venv, { recursive: true });
  await fs.writeFile(path.join(venv, 'keep.txt'), 'x');
  await installPlugin(repo, home, venv, '1.0.2');
  await fs.access(path.join(venv, 'keep.txt'));
});

test('a file changed in the data folder (other size or only a new time) is written again', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
  const { target } = await installPlugin(repo, home, null, '1.0.0');
  const skill = path.join(target, 'skills/companion/SKILL.md');
  const original = await fs.readFile(skill, 'utf8');
  await fs.writeFile(skill, 'cut off');
  assert.equal((await installPlugin(repo, home, null, '1.0.0')).rewritten, true);
  assert.equal(await fs.readFile(skill, 'utf8'), original);
  await fs.utimes(skill, new Date(2000, 0, 1), new Date(2000, 0, 1));
  assert.equal((await installPlugin(repo, home, null, '1.0.0')).rewritten, true);
  assert.equal((await installPlugin(repo, home, null, '1.0.0')).rewritten, false);
});

test('a stamp from the version before (a plain list of files) makes one new copy, then nothing more', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
  const { target } = await installPlugin(repo, home, null, '1.0.0');
  const stampFile = path.join(target, '.install.json');
  const stamp = JSON.parse(await fs.readFile(stampFile, 'utf8')) as { files: Record<string, unknown> };
  await fs.writeFile(stampFile, JSON.stringify({ ...stamp, files: Object.keys(stamp.files) }));
  assert.equal((await installPlugin(repo, home, null, '1.0.0')).rewritten, true);
  assert.equal((await installPlugin(repo, home, null, '1.0.0')).rewritten, false);
});

test('a changed skill in the app is copied again even with the same version', async () => {
  const repo2 = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-repo-'));
  const skill = path.join(repo2, 'claude-plugin/skills/companion/SKILL.md');
  await fs.mkdir(path.dirname(skill), { recursive: true });
  await fs.writeFile(skill, '---\nname: companion\n---\nold\n');
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
  const { target } = await installPlugin(repo2, home, null, '1.0.0');
  await fs.writeFile(skill, '---\nname: companion\n---\nnew\n');
  assert.equal((await installPlugin(repo2, home, null, '1.0.0')).rewritten, true);
  assert.match(await fs.readFile(path.join(target, 'skills/companion/SKILL.md'), 'utf8'), /new/);
});

test('a drive without links: the skills are still copied, the script skill just has no scripts for Claude', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
  const realSymlink = fs.symlink;
  (fs as { symlink: typeof fs.symlink }).symlink = async () => {
    throw Object.assign(new Error('not supported'), { code: 'ENOTSUP' });
  };
  try {
    const { target } = await installPlugin(repo, home, path.join(home, 'python'));
    await fs.access(path.join(target, 'skills/companion/SKILL.md'));
    await fs.access(path.join(target, 'skills/solve-math-rigorously/SKILL.md'));
    assert.deepEqual(scriptSkills(), []);
  } finally {
    (fs as { symlink: typeof fs.symlink }).symlink = realSymlink;
  }
});
