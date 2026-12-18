import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from './helpers/tempIbisHome.ts';

const home = await useTempIbisHome('ibis-settings-');
delete process.env.IBIS_TUTOR_MODEL;
const settings = await import('../src/main/infrastructure/settings/settings.ts');
const location = await import('../src/main/infrastructure/persistence/location.ts');

const tempDir = (name: string) => fs.mkdtemp(path.join(os.tmpdir(), `ibis-loc-${name}-`));
const exists = (p: string) =>
  fs.access(p).then(
    () => true,
    () => false,
  );
const write = async (file: string, content: unknown) => {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, typeof content === 'string' ? content : JSON.stringify(content));
};

const OFF = [
  { id: 'antigravity', enabled: false },
  { id: 'codex', enabled: false },
];

test('settings: an old file that only knows Claude keeps Claude first; the new agents are off', async () => {
  await write(path.join(home, 'settings.json'), {
    mode: 'kids',
    agents: [{ id: 'claude', enabled: true, model: 'opus' }],
  });
  await settings.loadSettings();
  assert.deepEqual(settings.agents(), [{ id: 'claude', enabled: true, model: 'opus' }, ...OFF]);
});

test('settings: broken or unknown values are left out, never a crash', async () => {
  assert.deepEqual(settings.cleanSettings(null), {});
  assert.deepEqual(settings.cleanSettings({ mode: 'admin', model: 'rm -rf /', theme: 'pink' }), {});
  assert.deepEqual(settings.cleanSettings({ theme: 'light' }), { theme: 'light' });
  assert.deepEqual(settings.cleanSettings({ weekStart: 7 }), {});
  assert.deepEqual(settings.cleanSettings({ weekStart: '1' }), {});
  assert.deepEqual(settings.cleanSettings({ weekStart: 1.5 }), {});
  assert.deepEqual(settings.cleanSettings({ weekStart: 0 }), { weekStart: 0 });
  assert.deepEqual(settings.cleanSettings({ mode: 'adults', model: 'claude-sonnet-5-5' }), { mode: 'adults' });
  assert.deepEqual(settings.cleanSettings({ agents: [{ id: 'claude', model: 'claude-sonnet-5-5' }, { id: 'x' }] }), {
    agents: [{ id: 'claude', enabled: true, model: 'claude-sonnet-5-5' }, ...OFF],
  });
  await write(path.join(home, 'settings.json'), '{ broken');
  assert.deepEqual(await settings.loadSettings(), {});
  assert.equal(settings.mode(), null);
  assert.deepEqual(settings.agents(), [{ id: 'claude', enabled: true }, ...OFF]);
  assert.equal(settings.theme(), 'system');
  assert.equal(settings.weekStart(), 1);
});

test('settings: the week can start on another day', async () => {
  await write(path.join(home, 'settings.json'), {});
  await settings.loadSettings();
  assert.equal(settings.weekStart(), 1);
  await settings.saveSettings({ weekStart: 0 });
  assert.equal(settings.weekStart(), 0);
  assert.equal(JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8')).weekStart, 0);
});

test('settings: saving keeps fields a newer version wrote, the agents count for the next Claude call', async () => {
  const { claudeCall } = await import('../src/main/infrastructure/agents/claude/claudeCall.ts');
  await write(path.join(home, 'settings.json'), { mode: 'kids', future: 1 });
  await settings.loadSettings();
  assert.deepEqual(claudeCall(), { model: 'sonnet' });
  await settings.saveSettings({ agents: [{ id: 'claude', enabled: true, model: 'opus', effort: 'normal' }] });
  const file = JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8'));
  assert.deepEqual(file, {
    mode: 'kids',
    future: 1,
    agents: [{ id: 'claude', enabled: true, model: 'opus', effort: 'normal' }, ...OFF],
  });
  assert.deepEqual(claudeCall(), { model: 'opus', effort: 'medium' });
  assert.equal(settings.isAdults(), false);
  process.env.IBIS_TUTOR_MODEL = 'haiku';
  assert.equal(claudeCall().model, 'haiku');
  delete process.env.IBIS_TUTOR_MODEL;
  await settings.saveSettings({ mode: 'adults' });
  assert.equal(settings.isAdults(), true);
});

test("settings: the parents' practice amounts keep only valid deviations from the suggestion", async () => {
  assert.deepEqual(settings.cleanSettings({ amounts: { tasksPer10: 8, wordsPer10: 'many', pagesPerSheet: 9 } }), {
    amounts: { tasksPer10: 8 },
  });
  assert.deepEqual(settings.cleanSettings({ amounts: 'all' }), {});
  await write(path.join(home, 'settings.json'), { theme: 'dark', amounts: { pagesPerSheet: 3 } });
  await settings.loadSettings();
  assert.deepEqual(settings.amounts(), { pagesPerSheet: 3 });
  await settings.saveSettings({ amounts: {} });
  assert.deepEqual(settings.amounts(), { pagesPerSheet: 3 }, 'no edit changes nothing');
  await settings.saveSettings({ amounts: { pagesPerSheet: null } });
  assert.deepEqual(settings.amounts(), {});
  assert.equal(JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8')).theme, 'dark');
});

test('data folder: IBIS_HOME wins, then the chosen folder, then ~/.ibis-tutor', async () => {
  const dir = await tempDir('resolve');
  const file = path.join(dir, 'location.json');
  assert.deepEqual(location.resolveHome({ IBIS_HOME: '/tmp/x' }, file), { home: '/tmp/x', source: 'env' });
  assert.equal(location.resolveHome({}, file).source, 'default');
  await write(file, '{ broken');
  assert.equal(location.resolveHome({}, file).source, 'default');
  await write(file, { home: 'relative/path' });
  assert.equal(location.resolveHome({}, file).source, 'default');
  await fs.mkdir(path.join(dir, 'data'));
  await write(file, { home: path.join(dir, 'data') });
  assert.equal(
    location.resolveHome({}, file).missing,
    true,
    'an empty folder (e.g. an unmounted drive) counts as missing',
  );
  await write(path.join(dir, 'data', 'version.json'), { format: 2 });
  assert.deepEqual(location.resolveHome({}, file), { home: path.join(dir, 'data'), source: 'chosen' });
  assert.match(location.configDir('darwin', {}, '/Users/kim'), /Library\/Application Support\/Ibis Tutor$/);
});

test('data folder: copy the data, check it, and remember the new folder', async () => {
  const dir = await tempDir('copy');
  const from = path.join(dir, 'old');
  await write(path.join(from, 'version.json'), { format: 2 });
  await write(path.join(from, 'kids/kim/profile.json'), { id: 'kim', nickname: 'Kim' });
  await write(path.join(from, 'kids/kim/material/photo.png'), 'png-bytes');
  await write(path.join(from, 'agent-skills/.agents/skills/x/SKILL.md'), 'x');
  // Why: a link that some drives cannot hold.
  await fs.symlink(path.join(dir, 'python'), path.join(from, 'agent-skills/.agents/skills/x/.venv'));
  const file = path.join(dir, 'config/location.json');

  const target = await location.changeHome(from, path.join(dir, 'new'), 'copy', file);
  assert.equal(target, path.join(dir, 'new'));
  assert.equal(
    await exists(path.join(target, 'agent-skills')),
    false,
    'the skills are made again at start, not copied',
  );
  assert.equal(await fs.readFile(path.join(target, 'kids/kim/material/photo.png'), 'utf8'), 'png-bytes');
  assert.ok(await exists(path.join(from, 'kids/kim/profile.json')), 'the old folder stays as a backup');
  assert.equal(location.resolveHome({}, file).home, target);
  assert.equal(await exists(path.join(target, '.ibis-write-test')), false);

  await assert.rejects(location.changeHome(target, from, 'copy', file), /schon Ibis-Daten/);
  assert.equal(await location.changeHome(target, from, 'use', file), from);
  assert.equal(location.resolveHome({}, file).home, from);
});

test('data folder: a folder with other files gets a sub folder, nesting and the same folder are refused', async () => {
  const dir = await tempDir('check');
  const from = path.join(dir, 'data');
  await write(path.join(from, 'version.json'), { format: 2 });
  const documents = path.join(dir, 'Documents');
  await write(path.join(documents, 'letter.txt'), 'hello');
  assert.deepEqual(await location.checkTarget(from, documents), {
    path: path.join(documents, 'Ibis Tutor'),
    ibisData: false,
  });
  assert.deepEqual(await location.checkTarget(from, path.join(dir, 'empty')), {
    path: path.join(dir, 'empty'),
    ibisData: false,
  });
  await assert.rejects(location.checkTarget(from, from), /schon der Datenordner/);
  await assert.rejects(location.checkTarget(from, path.join(from, 'inner')), /nicht im alten/);
  assert.deepEqual(await location.checkTarget(from, dir), { path: path.join(dir, 'Ibis Tutor'), ibisData: false });
  await assert.rejects(location.checkTarget(from, 'relative'), /Ordner/);
});

test('data folder: a chosen folder that is gone is reported as missing, not made again', async () => {
  const dir = await tempDir('missing');
  const file = path.join(dir, 'location.json');
  await write(file, { home: path.join(dir, 'drive', 'Ibis Tutor') });
  assert.deepEqual(location.resolveHome({}, file), {
    home: path.join(dir, 'drive', 'Ibis Tutor'),
    source: 'chosen',
    missing: true,
  });
  assert.equal(await exists(path.join(dir, 'drive')), false);
  await location.forgetChosenHome(file);
  assert.equal(location.resolveHome({}, file).source, 'default');
});

test(
  'data folder: a failed copy removes only what it copied, never what was in the folder before',
  { skip: process.getuid?.() === 0 },
  async () => {
    const dir = await tempDir('failed');
    const from = path.join(dir, 'data');
    await write(path.join(from, 'version.json'), { format: 2 });
    await write(path.join(from, 'kids/kim/profile.json'), { id: 'kim' });
    await write(path.join(from, 'kids/kim/locked.json'), '{}');
    await fs.chmod(path.join(from, 'kids/kim/locked.json'), 0o000);
    const target = path.join(dir, 'notes');
    await write(path.join(target, '.git/HEAD'), 'ref: refs/heads/main');
    const file = path.join(dir, 'location.json');
    try {
      await assert.rejects(location.changeHome(from, target, 'copy', file));
    } finally {
      await fs.chmod(path.join(from, 'kids/kim/locked.json'), 0o644);
    }
    assert.ok(await exists(path.join(target, '.git/HEAD')), 'what was there stays');
    assert.equal(await exists(path.join(target, 'kids')), false);
    assert.equal(await exists(file), false, 'the folder is not changed');
  },
);

test('data folder: the password fingerprint goes along, so only parents can go back to the default folder', async () => {
  const password = await import('../src/main/infrastructure/auth/password.ts');
  await password.setPassword('geheim');
  const lock = await password.readFingerprint();
  const dir = await tempDir('lock');
  const from = path.join(dir, 'data');
  await write(path.join(from, 'version.json'), { format: 2 });
  const file = path.join(dir, 'location.json');
  await location.changeHome(from, path.join(dir, 'new'), 'copy', file, lock);
  const kept = location.chosenLock(file);
  assert.equal(await password.matches(kept, 'geheim'), true);
  assert.equal(await password.matches(kept, 'falsch'), false);
  assert.equal(await password.matches(null, 'geheim'), false);
  assert.equal(location.chosenLock(path.join(dir, 'none.json')), null);
});

test('data folder: a sub folder whose name starts with .. is inside', async () => {
  const dir = await tempDir('dots');
  const from = path.join(dir, 'data');
  await write(path.join(from, 'version.json'), { format: 2 });
  await assert.rejects(location.checkTarget(from, path.join(from, '..backup')), /nicht im alten/);
});

test('data folder: an empty start is marked, the confirmed folder gets no second sub folder, and the password copy follows', async () => {
  const dir = await tempDir('round3');
  const from = path.join(dir, 'data');
  await write(path.join(from, 'version.json'), { format: 2 });
  const file = path.join(dir, 'location.json');

  const empty = await location.changeHome(from, path.join(dir, 'empty'), 'use', file);
  assert.equal(location.resolveHome({}, file).missing, undefined, 'kids/ marks it as an Ibis folder');
  assert.ok(await exists(path.join(empty, 'kids')));

  const confirmed = path.join(dir, 'docs', 'Ibis Tutor');
  await write(path.join(confirmed, 'note.txt'), 'mine');
  assert.equal(await location.changeHome(from, confirmed, 'copy', file), confirmed);

  await location.refreshLock({ salt: 's', hash: 'h' }, file);
  assert.deepEqual(location.chosenLock(file), { salt: 's', hash: 'h' });
  await location.refreshLock(null, file);
  assert.equal(location.chosenLock(file), null);
  await location.refreshLock({ salt: 's', hash: 'h' }, path.join(dir, 'none.json'));
  assert.equal(await exists(path.join(dir, 'none.json')), false);
});

test('data folder: a copy never overwrites a file that is already there, and a failed copy keeps it', async () => {
  const dir = await tempDir('nooverwrite');
  const from = path.join(dir, 'data');
  await write(path.join(from, 'version.json'), { format: 2 });
  await write(path.join(from, 'settings.json'), { mode: 'kids' });
  const target = path.join(dir, 'mine', 'Ibis Tutor');
  await write(path.join(target, 'settings.json'), 'their own');
  await assert.rejects(location.changeHome(from, target, 'copy', path.join(dir, 'location.json')));
  assert.equal(await fs.readFile(path.join(target, 'settings.json'), 'utf8'), 'their own');
  assert.equal(await exists(path.join(target, 'version.json')), false, 'what the copy added is removed again');
});

test('config folder: IBIS_CONFIG_DIR moves location.json (for tests and trying things out)', () => {
  assert.equal(location.configDir('darwin', { IBIS_CONFIG_DIR: '/tmp/ibis-config' }, '/Users/kim'), '/tmp/ibis-config');
  assert.equal(
    location.configDir('linux', { IBIS_CONFIG_DIR: 'relative' }, '/home/kim'),
    '/home/kim/.config/Ibis Tutor',
    'only an absolute path counts',
  );
});

test('settings: two saves at the same time both end up in the file', async () => {
  await write(path.join(home, 'settings.json'), { mode: 'kids' });
  await settings.loadSettings();
  const agents = [{ id: 'claude' as const, enabled: true, model: 'opus' }];
  await Promise.all([settings.saveSettings({ theme: 'dark' }), settings.saveSettings({ agents })]);
  const file = JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8'));
  assert.deepEqual({ theme: file.theme, agents: file.agents }, { theme: 'dark', agents: [...agents, ...OFF] });
});

test('settings: saving the update settings keeps unknown fields a newer version wrote inside «updates»', async () => {
  await write(path.join(home, 'settings.json'), { updates: { auto: false, channel: 'stable', future: 1 } });
  await settings.loadSettings();
  await settings.saveSettings({ updates: { auto: false, channel: 'stable', lastCheck: '2026-12-01T10:00:00.000Z' } });
  const file = JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8'));
  assert.deepEqual(file.updates, { auto: false, channel: 'stable', future: 1, lastCheck: '2026-12-01T10:00:00.000Z' });
});

test('settings: two quick saves of different practice amounts both stay', async () => {
  await write(path.join(home, 'settings.json'), { amounts: { wordsPer10: 20 } });
  await settings.loadSettings();
  await Promise.all([
    settings.saveSettings({ amounts: { tasksPer10: 8 } }),
    settings.saveSettings({ amounts: { pagesPerSheet: 3, wordsPer10: null } }),
  ]);
  const file = JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8'));
  assert.deepEqual(file.amounts, { tasksPer10: 8, pagesPerSheet: 3 });
  assert.deepEqual(settings.amounts(), { tasksPer10: 8, pagesPerSheet: 3 });
});
