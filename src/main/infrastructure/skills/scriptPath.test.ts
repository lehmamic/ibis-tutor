import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { resolveScript } from './scriptPath.ts';

async function skills() {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-skills-')));
  const scripts = path.join(root, 'maths', 'scripts');
  await fs.mkdir(scripts, { recursive: true });
  await fs.writeFile(path.join(scripts, 'verify.py'), 'print(1)');
  await fs.writeFile(path.join(scripts, 'setup.sh'), 'echo');
  await fs.writeFile(path.join(root, 'maths', 'outside.py'), 'print(2)');
  await fs.mkdir(path.join(root, 'plain'));
  const elsewhere = path.join(root, '..', path.basename(root) + '-elsewhere.py');
  await fs.writeFile(elsewhere, 'print(3)');
  return { root, scripts, elsewhere };
}

test('a script directly in the scripts folder of a skill resolves to its real path', async () => {
  const { root, scripts } = await skills();
  assert.deepEqual(await resolveScript(root, 'maths', 'verify.py'), {
    skill: path.join(root, 'maths'),
    script: path.join(scripts, 'verify.py'),
  });
});

test('a link to another script inside scripts/ is allowed', async () => {
  const { root, scripts } = await skills();
  await fs.symlink(path.join(scripts, 'verify.py'), path.join(scripts, 'again.py'));
  assert.equal((await resolveScript(root, 'maths', 'again.py')).script, path.join(scripts, 'verify.py'));
});

test('a path outside scripts/, .., an absolute path, an unknown skill or a skill without scripts is refused', async () => {
  const { root } = await skills();
  const refused = [
    ['maths', '../outside.py'],
    ['maths', 'outside.py'],
    ['..', 'verify.py'],
    ['maths/scripts', 'verify.py'],
    ['/etc', 'verify.py'],
    ['maths', '/etc/passwd'],
    ['nothing', 'verify.py'],
    ['plain', 'verify.py'],
    ['maths', 'setup.sh'],
    ['maths', 'missing.py'],
  ];
  for (const [skill, script] of refused)
    await assert.rejects(resolveScript(root, skill, script), /Script refused/, `${skill} ${script}`);
});

test('a link that leaves scripts/ is refused, also as a link to a .py file or as the scripts folder itself', async () => {
  const { root, scripts, elsewhere } = await skills();
  await fs.symlink(elsewhere, path.join(scripts, 'escape.py'));
  await fs.symlink(path.join(root, 'maths', 'outside.py'), path.join(scripts, 'up.py'));
  await assert.rejects(resolveScript(root, 'maths', 'escape.py'), /Script refused/);
  await assert.rejects(resolveScript(root, 'maths', 'up.py'), /Script refused/);
  await fs.mkdir(path.join(root, 'linked'));
  await fs.symlink(path.dirname(elsewhere), path.join(root, 'linked', 'scripts'));
  await assert.rejects(resolveScript(root, 'linked', path.basename(elsewhere)), /Script refused/);
  await fs.symlink(path.dirname(root), path.join(root, 'parent'));
  await assert.rejects(resolveScript(root, 'parent', 'verify.py'), /Script refused/);
});

test('a folder named like a script is refused', async () => {
  const { root, scripts } = await skills();
  await fs.mkdir(path.join(scripts, 'dir.py'));
  await assert.rejects(resolveScript(root, 'maths', 'dir.py'), /not a file/);
});
