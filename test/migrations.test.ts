import assert from 'node:assert/strict';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { MIGRATIONS } from '../src/main/infrastructure/persistence/migrations/index.ts';
import {
  checkMigrations,
  migrate,
  type Migration,
  readVersion,
} from '../src/main/infrastructure/persistence/migrations/runner.ts';
import { today } from '../src/shared/contracts/dates.ts';
import { AVATAR_GALLERY } from '../src/shared/views/avatars.ts';
import {
  checkMigrationLock,
  checkMigrationTests,
  checksum,
  type MigrationLock,
  readLock,
} from './architecture/locks.ts';

const quiet = () => {};
const tempDir = (name: string) => fs.mkdtemp(path.join(os.tmpdir(), `ibis-mig-${name}-`));
const exists = (p: string) =>
  fs.access(p).then(
    () => true,
    () => false,
  );
const write = async (file: string, content: unknown) => {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, typeof content === 'string' ? content : JSON.stringify(content));
};

test('the shipped migrations are numbered 1, 2, 3 … without gaps', () => {
  assert.doesNotThrow(() => checkMigrations(MIGRATIONS));
  assert.throws(() => checkMigrations([{ version: 2, name: 'x', run: async () => {} }]), /expected 1/);
});

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../src/main/infrastructure/persistence/migrations');
const MIGRATION_LOCK = 'test/architecture/migrations.lock.json';
const THIS_FILE = fileURLToPath(import.meta.url);

test('the shipped migrations match their checksums in the lock', () => {
  const lock = readLock<MigrationLock>(path.resolve(import.meta.dirname, '..', MIGRATION_LOCK));
  assert.deepEqual(checkMigrationLock(MIGRATIONS_DIR, lock, MIGRATION_LOCK), []);
});

test('the migration lock catches a changed, an unlocked and a lost migration, and lets an unchanged one pass', async () => {
  const dir = await tempDir('lock');
  await write(path.join(dir, '001-a.ts'), 'export const a = 1;\n');
  await write(path.join(dir, '002-b.ts'), 'export const b = 2;\n');
  await write(path.join(dir, '003-c.ts'), 'export const c = 3;\n');
  await write(path.join(dir, 'index.ts'), 'export {};\n');
  const lock = {
    '001-a.ts': checksum('export const a = 1;\r\n'),
    '002-b.ts': checksum('export const b = 1;\n'),
    '004-d.ts': checksum('x'),
  };
  const found = checkMigrationLock(dir, lock, 'lock.json');
  assert.deepEqual(
    found.map((p) => p.replace(/\. .*$/s, '')),
    [
      '002-b.ts: a shipped migration changed',
      '003-c.ts: a new migration has no checksum in lock.json',
      '004-d.ts: is in lock.json but gone',
    ],
  );
  assert.match(found[0], /Instead: revert it and write migration v4/);
  assert.match(
    found[1],
    new RegExp(`Instead: once it is final, add "003-c.ts": "${checksum('export const c = 3;\n')}"`),
  );
});

test('every migration has a test named after its version', () => {
  assert.deepEqual(checkMigrationTests(MIGRATIONS.length, fsSync.readFileSync(THIS_FILE, 'utf8')), []);
  assert.deepEqual(checkMigrationTests(2, 'test(\'v1: a\', f);\ntest("v2: b", f);\n'), []);
  assert.deepEqual(
    checkMigrationTests(3, "test('v1: a', f);\ntest('v3: c', f);\n").map((p) => p.replace(/\. .*$/s, '')),
    ['migration v2 has no test'],
  );
});

test('runs only the migrations that have not run yet, in order', async () => {
  const home = await tempDir('order');
  const ran: number[] = [];
  const list: Migration[] = [1, 2, 3].map((v) => ({
    version: v,
    name: 'step ' + v,
    run: async () => {
      ran.push(v);
    },
  }));
  await write(path.join(home, 'version.json'), {
    format: 1,
    app: '1.0.0-alpha.2',
    migrations: [{ version: 1, name: 'step 1', at: '2026-01-01' }],
  });
  await write(path.join(home, 'kids/kim/profile.json'), { id: 'kim' });

  const report = await migrate({ home, appVersion: '1.0.0-alpha.3', migrations: list, log: quiet });
  assert.deepEqual(ran, [2, 3]);
  assert.equal(report.from, 1);
  assert.equal(report.to, 3);
  const v = await readVersion(home);
  assert.equal(v.format, 3);
  assert.equal(v.app, '1.0.0-alpha.3');
  assert.deepEqual(
    v.migrations.map((m) => m.version),
    [1, 2, 3],
  );
  assert.ok(report.backup && (await exists(path.join(report.backup, 'kids/kim/profile.json'))));
  assert.equal(JSON.parse(await fs.readFile(path.join(report.backup!, 'version.json'), 'utf8')).format, 1);

  ran.length = 0;
  const again = await migrate({ home, appVersion: '1.0.0-alpha.3', migrations: list, log: quiet });
  assert.deepEqual(ran, []);
  assert.equal(again.backup, null);
});

test('a failing migration stops the row, does not crash, and runs again at the next start', async () => {
  const home = await tempDir('fail');
  // Why: a folder with data; a new one would skip all migrations.
  await write(path.join(home, 'parents.json'), { hash: 'x' });
  let broken = true;
  const list: Migration[] = [
    { version: 1, name: 'ok', run: async () => {} },
    {
      version: 2,
      name: 'broken',
      run: async () => {
        if (broken) throw new Error('boom');
      },
    },
    { version: 3, name: 'after', run: async () => {} },
  ];
  const first = await migrate({ home, appVersion: '1.0.0', migrations: list, log: quiet });
  assert.equal(first.to, 1);
  assert.deepEqual(first.failed, { version: 2, error: 'boom' });
  assert.equal((await readVersion(home)).format, 1);

  broken = false;
  const second = await migrate({ home, appVersion: '1.0.0', migrations: list, log: quiet });
  assert.deepEqual(second.ran, ['broken', 'after']);
  assert.equal((await readVersion(home)).format, 3);
});

test('a new folder starts in the newest format and runs no migrations', async () => {
  const ran: number[] = [];
  const list: Migration[] = [1, 2, 3].map((v) => ({
    version: v,
    name: 'step ' + v,
    run: async () => {
      ran.push(v);
    },
  }));

  const root = await tempDir('fresh');
  const home = path.join(root, '.ibis-tutor');
  const report = await migrate({
    home,
    legacyHome: path.join(root, '.ibis-studio'),
    appVersion: '1.2.0',
    migrations: list,
    log: quiet,
  });
  assert.equal(ran.length, 0, 'no migration runs');
  assert.equal(report.to, 3);
  assert.equal(report.backup, null);
  assert.equal(report.failed, undefined);
  assert.deepEqual(await readVersion(home), { format: 3, app: '1.2.0', since: '1.2.0', migrations: [] });

  const more: Migration[] = [
    ...list,
    {
      version: 4,
      name: 'step 4',
      run: async () => {
        ran.push(4);
      },
    },
  ];
  await write(path.join(home, 'parents.json'), { hash: 'x' });
  const later = await migrate({ home, appVersion: '1.3.0', migrations: more, log: quiet });
  assert.deepEqual(ran, [4]);
  assert.equal(later.from, 3);
  const v = await readVersion(home);
  assert.equal(v.format, 4);
  assert.equal(v.since, '1.2.0');
  assert.equal(v.app, '1.3.0');

  const chosen = await tempDir('chosen');
  await write(path.join(chosen, 'agent-skills/.agents/skills/x/SKILL.md'), 'x');
  await write(path.join(chosen, 'version.json'), '{ not json');
  ran.length = 0;
  await migrate({ home: chosen, appVersion: '1.2.0', migrations: list, log: quiet });
  assert.deepEqual(ran, []);
  assert.equal((await readVersion(chosen)).format, 3);

  const used = await tempDir('used');
  await fs.mkdir(path.join(used, 'kids'));
  // Why: the Finder leaves a .DS_Store when the parents look into the folder.
  await write(path.join(used, 'kids/.DS_Store'), 'x');
  await migrate({ home: used, appVersion: '1.2.0', migrations: list, log: quiet });
  assert.deepEqual(ran, []);
  assert.equal((await readVersion(used)).since, '1.2.0');
});

test('a folder with data but without version.json, or old data in the legacy folder, runs all migrations', async () => {
  const ran: number[] = [];
  const list: Migration[] = [1, 2].map((v) => ({
    version: v,
    name: 'step ' + v,
    run: async () => {
      ran.push(v);
    },
  }));

  const old = await tempDir('old');
  await write(path.join(old, 'kids/kim/profile.json'), { id: 'kim' });
  await migrate({ home: old, appVersion: '1.2.0', migrations: list, log: quiet });
  assert.deepEqual(ran, [1, 2]);
  assert.equal((await readVersion(old)).since, undefined);

  ran.length = 0;
  const root = await tempDir('legacy');
  await write(path.join(root, '.ibis-studio/parents.json'), { hash: 'x' });
  await migrate({
    home: path.join(root, '.ibis-tutor'),
    legacyHome: path.join(root, '.ibis-studio'),
    appVersion: '1.2.0',
    migrations: list,
    log: quiet,
  });
  assert.deepEqual(ran, [1, 2]);
});

test('a kid called backups is data', async () => {
  const home = await tempDir('kid-backups');
  await write(path.join(home, 'kids/backups/profile.json'), { id: 'backups' });
  let ran = false;
  await migrate({
    home,
    appVersion: '1.0.0',
    migrations: [
      {
        version: 1,
        name: 'x',
        run: async () => {
          ran = true;
        },
      },
    ],
    log: quiet,
  });
  assert.equal(ran, true);
});

test('cleaning up old backups never deletes the new one', async () => {
  const home = await tempDir('clock');
  await write(path.join(home, 'parents.json'), { hash: 'x' });
  // Why: a backup from the future, as if the clock was set back.
  await fs.mkdir(path.join(home, 'backups', '9999-from-the-future-v0'), { recursive: true });
  const report = await migrate({
    home,
    appVersion: '1.0.0',
    migrations: [{ version: 1, name: 'x', run: async () => {} }],
    keepBackups: 1,
    log: quiet,
  });
  assert.ok(report.backup && (await exists(report.backup)));
  assert.deepEqual(await fs.readdir(path.join(home, 'backups')), [path.basename(report.backup!)]);
});

test('an old folder that cannot be read right now is not taken for new', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root can read every folder');
  const root = await tempDir('locked');
  const legacyHome = path.join(root, '.ibis-studio');
  const home = path.join(root, '.ibis-tutor');
  await write(path.join(legacyHome, 'parents.json'), { hash: 'x' });
  await fs.chmod(legacyHome, 0o000);
  t.after(() => fs.chmod(legacyHome, 0o755));
  const ran: number[] = [];
  const list: Migration[] = [1, 2].map((v) => ({
    version: v,
    name: 'step ' + v,
    run: async () => {
      ran.push(v);
    },
  }));
  const report = await migrate({ home, legacyHome, appVersion: '1.2.0', migrations: list, log: quiet });
  assert.deepEqual(ran, [1, 2]);
  assert.equal(report.failed, undefined);
  assert.equal((await readVersion(home)).since, undefined);
});

test('a version.json that cannot be read right now is not taken for format 0', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root can read every file');
  const newer = await tempDir('newer');
  await write(path.join(newer, 'version.json'), { format: 99, app: '9.0.0', migrations: [] });
  await write(path.join(newer, 'parents.json'), { hash: 'x' });
  await fs.chmod(path.join(newer, 'version.json'), 0o000);
  t.after(() => fs.chmod(path.join(newer, 'version.json'), 0o644));
  let ran = false;
  const report = await migrate({
    home: newer,
    appVersion: '1.0.0',
    migrations: [
      {
        version: 1,
        name: 'x',
        run: async () => {
          ran = true;
        },
      },
    ],
    log: quiet,
  });
  assert.ok(report.failed);
  assert.equal(ran, false);
});

test('a socket in the data folder does not block the backup', async () => {
  const net = await import('node:net');
  const home = await tempDir('socket');
  await write(path.join(home, 'parents.json'), { hash: 'x' });
  const server = net.createServer().listen(path.join(home, 'ibis.sock'));
  await new Promise((r) => server.once('listening', r));
  try {
    const report = await migrate({
      home,
      appVersion: '1.0.0',
      migrations: [{ version: 1, name: 'x', run: async () => {} }],
      log: quiet,
    });
    assert.equal(report.failed, undefined);
    assert.ok(report.backup && (await exists(path.join(report.backup, 'parents.json'))));
  } finally {
    server.close();
  }
});

test('a backup that fails halfway leaves no half copy', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root can read every file');
  const home = await tempDir('halfcopy');
  await write(path.join(home, 'parents.json'), { hash: 'x' });
  await write(path.join(home, 'secret.json'), {});
  await fs.chmod(path.join(home, 'secret.json'), 0o000);
  t.after(() => fs.chmod(path.join(home, 'secret.json'), 0o644));
  const report = await migrate({
    home,
    appVersion: '1.0.0',
    migrations: [{ version: 1, name: 'x', run: async () => {} }],
    log: quiet,
  });
  assert.match(report.failed!.error, /backup failed/);
  assert.deepEqual(await fs.readdir(path.join(home, 'backups')).catch(() => []), []);
});

test('an old backup that cannot be deleted does not stop the migrations', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root can delete everything');
  const home = await tempDir('oldbackup');
  await write(path.join(home, 'parents.json'), { hash: 'x' });
  const old = path.join(home, 'backups', '0000-old-v0');
  await write(path.join(old, 'parents.json'), { hash: 'x' });
  await fs.chmod(old, 0o555);
  t.after(() => fs.chmod(old, 0o755));
  let ran = false;
  const report = await migrate({
    home,
    appVersion: '1.0.0',
    migrations: [
      {
        version: 1,
        name: 'x',
        run: async () => {
          ran = true;
        },
      },
    ],
    keepBackups: 1,
    log: quiet,
  });
  assert.equal(ran, true);
  assert.equal(report.failed, undefined);
  assert.ok(report.backup);
});

test('migrate never throws', async () => {
  const home = await tempDir('nothrow');
  const wrong = await migrate({
    home,
    appVersion: '1.0.0',
    migrations: [{ version: 2, name: 'x', run: async () => {} }],
    log: quiet,
  });
  assert.match(wrong.failed!.error, /expected 1/);
  assert.equal(wrong.failed!.version, undefined);

  const file = path.join(home, 'a-file');
  await write(file, 'x');
  const blocked = await migrate({ home: file, appVersion: '1.0.0', migrations: MIGRATIONS, log: quiet });
  assert.ok(blocked.failed);

  const noBackup = await tempDir('nobackup');
  await write(path.join(noBackup, 'parents.json'), { hash: 'x' });
  await write(path.join(noBackup, 'backups'), 'a file where the folder should be');
  let ran = false;
  const report = await migrate({
    home: noBackup,
    appVersion: '1.0.0',
    migrations: [
      {
        version: 1,
        name: 'x',
        run: async () => {
          ran = true;
        },
      },
    ],
    log: quiet,
  });
  assert.equal(ran, false);
  assert.match(report.failed!.error, /backup failed/);
  assert.equal(report.to, 0);

  const noWrite = await tempDir('nowrite');
  await write(path.join(noWrite, 'parents.json'), { hash: 'x' });
  const list: Migration[] = [
    {
      version: 1,
      name: 'blocks version.json',
      run: async () => {
        await fs.mkdir(path.join(noWrite, 'version.json', 'x'), { recursive: true });
      },
    },
    {
      version: 2,
      name: 'never',
      run: async () => {
        throw new Error('should not run');
      },
    },
  ];
  const stopped = await migrate({ home: noWrite, appVersion: '1.0.0', migrations: list, log: quiet });
  assert.equal(stopped.failed?.version, 1);
  assert.equal(stopped.to, 0);
});

test('a broken version.json counts as format 0, a newer one is left alone', async () => {
  const home = await tempDir('broken');
  await write(path.join(home, 'version.json'), '{ not json');
  assert.equal((await readVersion(home)).format, 0);

  await write(path.join(home, 'version.json'), { format: 99, app: '9.0.0', migrations: [] });
  const report = await migrate({ home, appVersion: '1.0.0', migrations: MIGRATIONS, log: quiet });
  assert.equal(report.newer, true);
  assert.equal((await readVersion(home)).format, 99);
});

test('only the newest backups are kept', async () => {
  const home = await tempDir('keep');
  await write(path.join(home, 'parents.json'), {});
  for (let v = 1; v <= 4; v++) {
    const list: Migration[] = Array.from({ length: v }, (_, i) => ({
      version: i + 1,
      name: 'm' + (i + 1),
      run: async () => {},
    }));
    await migrate({ home, appVersion: '1.0.0', migrations: list, keepBackups: 2, log: quiet });
    // Why: backups are named after the time.
    await new Promise((r) => setTimeout(r, 5));
  }
  const backups = await fs.readdir(path.join(home, 'backups'));
  assert.equal(backups.length, 2);
  assert.ok(backups.every((b) => !b.includes('backups')));
});

test('v1: the old folder ~/.ibis-studio moves to ~/.ibis-tutor', async () => {
  const root = await tempDir('v1');
  const legacyHome = path.join(root, '.ibis-studio');
  const home = path.join(root, '.ibis-tutor');
  await write(path.join(legacyHome, 'parents.json'), { hash: 'x' });
  await write(path.join(legacyHome, 'kids/kim/profile.json'), { id: 'kim' });

  const report = await migrate({
    home,
    legacyHome,
    appVersion: '1.0.0-alpha.3',
    migrations: MIGRATIONS.slice(0, 1),
    log: quiet,
  });
  assert.equal(report.to, 1);
  assert.equal(report.failed, undefined);
  assert.ok(await exists(path.join(home, 'kids/kim/profile.json')));
  assert.ok(await exists(path.join(home, 'parents.json')));
  assert.equal(await exists(legacyHome), false);
  assert.equal((await readVersion(home)).format, 1);

  await MIGRATIONS[0].run({ home, legacyHome, log: quiet });
  assert.ok(await exists(path.join(home, 'kids/kim/profile.json')));
});

test('v1: a fresh start without old data, and both folders with data', async () => {
  const root = await tempDir('v1b');
  const home = path.join(root, '.ibis-tutor');
  const fresh = await migrate({
    home,
    legacyHome: path.join(root, '.ibis-studio'),
    appVersion: '1.0.0',
    migrations: MIGRATIONS.slice(0, 1),
    log: quiet,
  });
  assert.equal(fresh.to, 1);
  assert.equal(fresh.backup, null);

  const legacyHome = path.join(root, 'old');
  await write(path.join(legacyHome, 'parents.json'), { hash: 'old' });
  await write(path.join(home, 'parents.json'), { hash: 'new' });
  await MIGRATIONS[0].run({ home, legacyHome, log: quiet });
  assert.equal(JSON.parse(await fs.readFile(path.join(home, 'parents.json'), 'utf8')).hash, 'new');
  assert.ok(await exists(path.join(legacyHome, 'parents.json')));
});

test('v2: folders with kids or a password are for kids, a new folder asks at the first start', async () => {
  const run = (home: string) => MIGRATIONS[1].run({ home, legacyHome: null, log: quiet });
  const settingsOf = async (home: string) => JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8'));

  const withKid = await tempDir('v2a');
  await write(path.join(withKid, 'version.json'), { format: 1, app: '1.0.0-alpha.3', migrations: [] });
  await write(path.join(withKid, 'kids/kim/profile.json'), { id: 'kim' });
  const report = await migrate({
    home: withKid,
    appVersion: '1.0.0-alpha.4',
    migrations: MIGRATIONS.slice(0, 2),
    log: quiet,
  });
  assert.equal(report.to, 2);
  assert.equal(report.failed, undefined);
  assert.equal((await settingsOf(withKid)).mode, 'kids');

  const withPassword = await tempDir('v2b');
  await write(path.join(withPassword, 'parents.json'), { hash: 'x' });
  await write(path.join(withPassword, 'settings.json'), { model: 'opus' });
  await run(withPassword);
  assert.deepEqual(await settingsOf(withPassword), { model: 'opus', mode: 'kids' });

  const adults = await tempDir('v2c');
  await write(path.join(adults, 'kids/sam/profile.json'), { id: 'sam' });
  await write(path.join(adults, 'settings.json'), { mode: 'adults' });
  await run(adults);
  await run(adults);
  assert.equal((await settingsOf(adults)).mode, 'adults');

  const broken = await tempDir('v2d');
  await write(path.join(broken, 'parents.json'), { hash: 'x' });
  await write(path.join(broken, 'settings.json'), '{ not json');
  await run(broken);
  assert.equal((await settingsOf(broken)).mode, 'kids');
  const fresh = await tempDir('v2e');
  await run(fresh);
  assert.equal(await exists(path.join(fresh, 'settings.json')), false);
});

test('v3: a folder for adults names the profile used last, kids and new folders stay as they are', async () => {
  const run = (home: string) => MIGRATIONS[2].run({ home, legacyHome: null, log: quiet });
  const settingsOf = async (home: string) => JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8'));

  const adults = await tempDir('v3a');
  await write(path.join(adults, 'version.json'), { format: 2, app: '1.0.0-alpha.4', migrations: [] });
  await write(path.join(adults, 'settings.json'), { mode: 'adults', model: 'opus' });
  await write(path.join(adults, 'kids/zoe-2/profile.json'), {
    id: 'zoe-2',
    created: '2026-03-01',
    lastDay: '2026-11-30',
  });
  await write(path.join(adults, 'kids/sam-1/profile.json'), {
    id: 'sam-1',
    created: '2026-02-01',
    lastDay: '2026-10-01',
  });
  await write(path.join(adults, 'kids/no-dates/profile.json'), { id: 'no-dates' });
  await write(path.join(adults, 'kids/broken/profile.json'), '{ not json');
  const report = await migrate({
    home: adults,
    appVersion: '1.0.0-alpha.5',
    migrations: MIGRATIONS.slice(0, 3),
    log: quiet,
  });
  assert.equal(report.to, 3);
  assert.equal(report.failed, undefined);
  assert.ok(report.backup);
  assert.deepEqual(await settingsOf(adults), { mode: 'adults', model: 'opus', adultProfile: 'zoe-2' });

  await write(path.join(adults, 'kids/aaa/profile.json'), { id: 'aaa', created: '2026-01-01', lastDay: '2026-12-01' });
  await run(adults);
  assert.equal((await settingsOf(adults)).adultProfile, 'zoe-2');

  const unused = await tempDir('v3e');
  await write(path.join(unused, 'settings.json'), { mode: 'adults' });
  await write(path.join(unused, 'kids/a/profile.json'), { id: 'a' });
  await write(path.join(unused, 'kids/b/profile.json'), { id: 'b', created: '2026-05-01' });
  await write(path.join(unused, 'kids/c/profile.json'), { id: 'c', created: '2026-01-01' });
  await run(unused);
  assert.equal((await settingsOf(unused)).adultProfile, 'c');

  const kids = await tempDir('v3b');
  await write(path.join(kids, 'settings.json'), { mode: 'kids' });
  await write(path.join(kids, 'kids/kim/profile.json'), { id: 'kim' });
  await run(kids);
  assert.deepEqual(await settingsOf(kids), { mode: 'kids' });
  const empty = await tempDir('v3c');
  await write(path.join(empty, 'settings.json'), { mode: 'adults' });
  await run(empty);
  assert.deepEqual(await settingsOf(empty), { mode: 'adults' });
  const broken = await tempDir('v3d');
  await write(path.join(broken, 'settings.json'), '{ not json');
  await run(broken);
  assert.equal(await fs.readFile(path.join(broken, 'settings.json'), 'utf8'), '{ not json');
});

test('v4: ibis-chat.json goes away, everything else in the kid folder stays', async () => {
  const run = (home: string) => MIGRATIONS[3].run({ home, legacyHome: null, log: quiet });

  const home = await tempDir('v4a');
  await write(path.join(home, 'version.json'), { format: 3, app: '1.0.0-alpha.5', migrations: [] });
  await write(path.join(home, 'kids/kim/ibis-chat.json'), [
    { from: 'ibis', text: 'Hallo' },
    { from: 'kid', text: 'Morgen ist Prüfung' },
    { from: 'app', text: 'Pause' },
  ]);
  await write(path.join(home, 'kids/lou/ibis-chat.json'), [{ from: 'ibis', text: 'Hallo Lou' }]);
  await write(path.join(home, 'kids/max/ibis-chat.json'), '{ kaputt');
  await write(path.join(home, 'kids/kim/journal.jsonl'), '{}\n');
  await write(path.join(home, 'kids/sam/profile.json'), { id: 'sam' });
  const report = await migrate({ home, appVersion: '1.0.0-alpha.5', migrations: MIGRATIONS.slice(0, 4), log: quiet });
  assert.equal(report.to, 4);
  assert.equal(report.failed, undefined);
  assert.equal(await exists(path.join(home, 'kids/kim/ibis-chat.json')), false);
  assert.equal(await exists(path.join(home, 'kids/lou/ibis-chat.json')), false);
  assert.equal(await exists(path.join(home, 'kids/max/ibis-chat.json')), false);
  const journal = (await fs.readFile(path.join(home, 'kids/kim/journal.jsonl'), 'utf8')).trim().split('\n');
  assert.equal(journal.length, 2);
  assert.match(
    JSON.parse(journal[1]).text,
    /^Last chat before the update .*: Ibis: Hallo \| Kind: Morgen ist Prüfung$/,
  );
  assert.equal(await exists(path.join(home, 'kids/lou/journal.jsonl')), false);
  assert.equal(await exists(path.join(home, 'kids/max/journal.jsonl')), false);
  assert.ok(await exists(path.join(home, 'kids/sam/profile.json')));
  assert.ok(report.backup && (await exists(path.join(report.backup, 'kids/kim/ibis-chat.json'))));

  await write(path.join(home, 'kids/kim/ibis-chat.json'), [
    { from: 'ibis', text: 'Hallo' },
    { from: 'kid', text: 'Morgen ist Prüfung' },
    { from: 'app', text: 'Pause' },
  ]);
  await run(home);
  assert.equal((await fs.readFile(path.join(home, 'kids/kim/journal.jsonl'), 'utf8')).trim().split('\n').length, 2);
  await run(await tempDir('v4b'));
});

test('v5: words, tasks and approved material get one topic per subject, safe to run twice', async () => {
  const run = (home: string) => MIGRATIONS[4].run({ home, legacyHome: null, log: quiet });
  const read = async (home: string, file: string) =>
    JSON.parse(await fs.readFile(path.join(home, 'kids/kim', file), 'utf8'));
  const home = await tempDir('v5a');
  await write(path.join(home, 'version.json'), { format: 4, app: '1.0.0-alpha.5', migrations: [] });
  await write(path.join(home, 'kids/kim/subjects.json'), [
    { id: 'ma', name: 'Mathe' },
    { id: 'fr', name: 'Französisch' },
    { id: 'mu', name: 'Musik' },
  ]);
  await write(path.join(home, 'kids/kim/words.json'), [
    { id: 'w1', subject: 'fr', question: 'die Mutter', answer: 'la mère' },
  ]);
  await write(path.join(home, 'kids/kim/tasks.json'), [
    { id: 't1', subject: 'ma', topic: 'Runden' },
    { id: 't2', subject: 'fr', topic: 'Begleiter' },
    { id: 't3', subject: 'gone', topic: 'x' },
  ]);
  await write(path.join(home, 'kids/kim/material.json'), [
    {
      id: 'm1',
      source: 'file',
      file: '1.jpg',
      jobId: 'job-1',
      subject: 'ma',
      status: 'approved',
      topics: [],
      created: '2026-10-01',
    },
    {
      id: 'm2',
      source: 'file',
      file: '2.jpg',
      jobId: 'job-2',
      subject: 'ma',
      status: 'waiting',
      topics: [],
      created: '2026-10-02',
    },
  ]);
  await write(path.join(home, 'kids/kim/inbox/job-1.json'), {
    id: 'job-1',
    kind: 'material',
    materialId: 'm1',
    file: '1.jpg',
    subjectId: 'ma',
    subject: 'Mathe',
    title: 'Runden',
    status: 'approved',
    created: '2026-10-01',
  });
  await write(path.join(home, 'kids/kim/inbox/job-2.json'), {
    id: 'job-2',
    kind: 'material',
    materialId: 'm2',
    file: '2.jpg',
    subjectId: 'ma',
    subject: 'Mathe',
    title: 'Neu',
    status: 'waiting',
    created: '2026-10-02',
  });
  await write(path.join(home, 'kids/kim/inbox/job-3.json'), {
    id: 'job-3',
    kind: 'worksheet-check',
    subjectId: 'ma',
    title: 'Blatt',
    status: 'approved',
    created: '2026-10-03',
  });

  const report = await migrate({ home, appVersion: '1.0.0-alpha.6', migrations: MIGRATIONS.slice(0, 5), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 5);
  const topics = await read(home, 'topics.json');
  assert.deepEqual(topics.map((t: { id: string; subject: string; name: string }) => [t.id, t.subject, t.name]).sort(), [
    ['tp-fr-bisher', 'fr', 'Bisheriger Stoff'],
    ['tp-ma-bisher', 'ma', 'Bisheriger Stoff'],
  ]);
  assert.ok(
    topics.every((t: { fromMaterial?: boolean }) => t.fromMaterial),
    'made by the app: removed once empty, keeps no subject alive',
  );
  assert.deepEqual(
    (await read(home, 'tasks.json')).map((t: { topicId?: string }) => t.topicId),
    ['tp-ma-bisher', 'tp-fr-bisher', undefined],
  );
  assert.equal((await read(home, 'words.json'))[0].topicId, 'tp-fr-bisher');
  assert.equal((await read(home, 'inbox/job-1.json')).topicId, 'tp-ma-bisher');
  assert.equal((await read(home, 'inbox/job-2.json')).topicId, undefined);
  assert.equal((await read(home, 'inbox/job-3.json')).topicId, undefined);
  assert.deepEqual(Object.keys((await read(home, 'material.json'))[0]).sort(), [
    'created',
    'file',
    'id',
    'jobId',
    'source',
  ]);

  topics[0].name = 'Dezimalzahlen';
  await write(path.join(home, 'kids/kim/topics.json'), topics);
  await run(home);
  const again = await read(home, 'topics.json');
  assert.equal(again.length, 2);
  assert.equal(again[0].name, 'Dezimalzahlen');

  const broken = await tempDir('v5b');
  await write(path.join(broken, 'kids/kim/subjects.json'), '{ not json');
  await write(path.join(broken, 'kids/kim/tasks.json'), [{ id: 't1', subject: 'ma' }]);
  await run(broken);
  assert.equal(await exists(path.join(broken, 'kids/kim/topics.json')), false);
  await run(await tempDir('v5c'));

  const alike = await tempDir('v5d');
  await write(path.join(alike, 'kids/kim/subjects.json'), [{ id: 'a_b' }, { id: 'a-b' }]);
  await write(path.join(alike, 'kids/kim/tasks.json'), [
    { id: 't1', subject: 'a_b' },
    { id: 't2', subject: 'a-b' },
  ]);
  await run(alike);
  const both = await read(alike, 'topics.json');
  assert.deepEqual(
    both.map((t: { id: string; subject: string }) => [t.id, t.subject]),
    [
      ['tp-a-b-bisher', 'a_b'],
      ['tp-a-b-2-bisher', 'a-b'],
    ],
  );
  assert.deepEqual(
    (await read(alike, 'tasks.json')).map((t: { topicId: string }) => t.topicId),
    ['tp-a-b-bisher', 'tp-a-b-2-bisher'],
  );
});

test('v5: material only the inbox knew gets its entry, and words and tasks learn their job, matched by a unique title', async () => {
  const run = (home: string) => MIGRATIONS[4].run({ home, legacyHome: null, log: quiet });
  const read = async (home: string, file: string) =>
    JSON.parse(await fs.readFile(path.join(home, 'kids/kim', file), 'utf8'));
  const home = await tempDir('v5e');
  await write(path.join(home, 'kids/kim/subjects.json'), [{ id: 'fr', name: 'Französisch' }]);
  await write(path.join(home, 'kids/kim/inbox/job-1.json'), {
    id: 'job-1',
    file: '1.jpg',
    subjectId: 'fr',
    subject: 'Französisch',
    title: 'Unité 2',
    status: 'approved',
    created: '2026-10-01',
  });
  await write(path.join(home, 'kids/kim/inbox/job-2.json'), {
    id: 'job-2',
    kind: 'exercises',
    file: '',
    subjectId: 'fr',
    subject: 'Französisch',
    title: 'Neue Übungen',
    status: 'approved',
    created: '2026-10-02',
  });
  await write(path.join(home, 'kids/kim/inbox/job-3.json'), {
    id: 'job-3',
    kind: 'exercises',
    file: '',
    subjectId: 'fr',
    subject: 'Französisch',
    title: 'Neue Übungen',
    status: 'approved',
    created: '2026-10-03',
  });
  await write(path.join(home, 'kids/kim/words.json'), [
    { id: 'w1', subject: 'fr', question: 'die Mutter', answer: 'la mère', source: 'Unité 2' },
  ]);
  await write(path.join(home, 'kids/kim/tasks.json'), [
    { id: 't1', subject: 'fr', source: 'Unité 2' },
    { id: 't2', subject: 'fr', source: 'Neue Übungen' },
  ]);
  await run(home);
  await run(home);
  const material = await read(home, 'material.json');
  assert.deepEqual(material, [{ id: 'm-job-1', source: 'file', file: '1.jpg', jobId: 'job-1', created: '2026-10-01' }]);
  assert.equal((await read(home, 'inbox/job-1.json')).materialId, 'm-job-1');
  const [w1] = await read(home, 'words.json');
  assert.deepEqual([w1.jobId, w1.materialId, w1.topicId], ['job-1', 'm-job-1', 'tp-fr-bisher']);
  const [t1, t2] = await read(home, 'tasks.json');
  assert.deepEqual([t1.jobId, t1.materialId], ['job-1', 'm-job-1']);
  assert.equal(t2.jobId, undefined);
  assert.equal(t2.topicId, 'tp-fr-bisher');
});

test("v6: old goals stay over the whole subject; the task copies on old sheets get their task's topic; safe to run twice", async () => {
  const run = (home: string) => MIGRATIONS[5].run({ home, legacyHome: null, log: quiet });
  const read = async (home: string, file: string) =>
    JSON.parse(await fs.readFile(path.join(home, 'kids/kim', file), 'utf8'));
  const home = await tempDir('v6a');
  await write(path.join(home, 'version.json'), { format: 5, app: '1.0.0-alpha.6', migrations: [] });
  await write(path.join(home, 'kids/kim/topics.json'), [
    { id: 'tp-ma-bisher', subject: 'ma', name: 'Bisheriger Stoff', status: 'active' },
  ]);
  const goals = [{ id: 'g1', subject: 'ma', kind: 'exam', title: 'Prüfung', topics: ['Runden'], status: 'active' }];
  const plan = [{ id: 's1', goalId: 'g1', subject: 'ma', status: 'open', focus: [] }];
  await write(path.join(home, 'kids/kim/goals.json'), goals);
  await write(path.join(home, 'kids/kim/plan.json'), plan);
  await write(path.join(home, 'kids/kim/tasks.json'), [
    { id: 't-1', subject: 'ma', topicId: 'tp-ma-bisher' },
    { id: 't-2', subject: 'ma' },
  ]);
  await write(path.join(home, 'kids/kim/worksheets/ws-old.json'), {
    id: 'ws-old',
    subject: 'ma',
    tasks: [{ id: 't-1' }, { id: 't-1~w1' }, { id: 't-2' }, { id: 't-3', topicId: 'tp-x' }],
  });
  await write(path.join(home, 'kids/kim/worksheets/ws-broken.json'), '{ not json');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.7', migrations: MIGRATIONS.slice(0, 6), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 6);
  assert.deepEqual(await read(home, 'goals.json'), goals, 'an old goal is not narrowed to «Bisheriger Stoff»');
  assert.deepEqual(await read(home, 'plan.json'), plan);
  const sheet = async () => JSON.parse(await fs.readFile(path.join(home, 'kids/kim/worksheets/ws-old.json'), 'utf8'));
  assert.deepEqual(
    (await sheet()).tasks.map((t: { topicId?: string }) => t.topicId),
    ['tp-ma-bisher', 'tp-ma-bisher', undefined, 'tp-x'],
  );
  await run(home);
  assert.deepEqual(
    (await sheet()).tasks.map((t: { topicId?: string }) => t.topicId),
    ['tp-ma-bisher', 'tp-ma-bisher', undefined, 'tp-x'],
  );

  const broken = await tempDir('v6b');
  await write(path.join(broken, 'kids/kim/goals.json'), '{ not json');
  await write(path.join(broken, 'kids/kim/plan.json'), [null, 3]);
  await run(broken);
  await run(await tempDir('v6c'));
});

test('v7: material entries hold a list of files, jobs lose batch and their own file; safe to run twice', async () => {
  const run = (home: string) => MIGRATIONS[6].run({ home, legacyHome: null, log: quiet });
  const read = async (home: string, file: string) =>
    JSON.parse(await fs.readFile(path.join(home, 'kids/kim', file), 'utf8'));
  const home = await tempDir('v7a');
  await write(path.join(home, 'version.json'), { format: 6, app: '1.0.0-alpha.4', migrations: [] });
  await write(path.join(home, 'kids/kim/material.json'), [
    { id: 'm1', source: 'file', file: '1-a.jpg', jobId: 'job-1', created: '2026-10-01' },
    { id: 'm2', source: 'text', text: 'Brüche', jobId: 'job-2', created: '2026-10-02' },
    'broken',
  ]);
  await write(path.join(home, 'kids/kim/inbox/job-1.json'), {
    id: 'job-1',
    kind: 'material',
    materialId: 'm1',
    file: '1-a.jpg',
    batch: 'b-1',
    subjectId: 'ma',
    subject: 'Mathe',
    title: 'A',
    status: 'waiting',
    created: '2026-10-01',
  });
  await write(path.join(home, 'kids/kim/inbox/job-2.json'), {
    id: 'job-2',
    kind: 'material',
    materialId: 'm2',
    file: '',
    text: 'Brüche',
    subjectId: 'ma',
    subject: 'Mathe',
    title: 'B',
    status: 'approved',
    created: '2026-10-02',
  });
  await write(path.join(home, 'kids/kim/inbox/job-3.json'), {
    id: 'job-3',
    file: '3-c.jpg',
    subjectId: 'ma',
    subject: 'Mathe',
    title: 'C',
    status: 'approved',
    created: '2026-09-01',
  });
  await write(path.join(home, 'kids/kim/inbox/job-4.json'), {
    id: 'job-4',
    kind: 'worksheet-check',
    file: 's1-scan.jpg',
    subjectId: 'ma',
    subject: 'ma',
    title: 'Blatt',
    status: 'approved',
    created: '2026-10-03',
  });

  const report = await migrate({ home, appVersion: '1.0.0-alpha.5', migrations: MIGRATIONS.slice(0, 7), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 7);
  await run(home);
  assert.deepEqual(await read(home, 'material.json'), [
    { id: 'm1', source: 'file', files: ['1-a.jpg'], jobId: 'job-1', created: '2026-10-01' },
    { id: 'm2', source: 'text', text: 'Brüche', jobId: 'job-2', created: '2026-10-02' },
    'broken',
  ]);
  const one = await read(home, 'inbox/job-1.json');
  assert.deepEqual([one.file, 'batch' in one, one.status], ['', false, 'waiting']);
  const three = await read(home, 'inbox/job-3.json');
  assert.deepEqual([three.kind, three.file], ['material', '3-c.jpg']);
  assert.equal((await read(home, 'inbox/job-4.json')).file, 's1-scan.jpg');

  await run(await tempDir('v7b'));
  const broken = await tempDir('v7c');
  await write(path.join(broken, 'kids/kim/material.json'), '{ not json');
  await write(path.join(broken, 'kids/kim/inbox/job-1.json'), '{ not json');
  await run(broken);
});

test('v8: the profile says about instead of goal, topics get the objectives of approved material; safe to run twice', async () => {
  const run = (home: string) => MIGRATIONS[7].run({ home, legacyHome: null, log: quiet });
  const read = async (home: string, file: string) =>
    JSON.parse(await fs.readFile(path.join(home, 'kids/kim', file), 'utf8'));
  const home = await tempDir('v8');
  await write(path.join(home, 'version.json'), { format: 7, app: '1.0.0-alpha.5', migrations: [] });
  await write(path.join(home, 'kids/kim/profile.json'), { id: 'kim', nickname: 'Kim', goal: 'Gymi' });
  await write(path.join(home, 'kids/lea/profile.json'), { id: 'lea', nickname: 'Lea', goal: 'x', about: 'mag Pferde' });
  await write(path.join(home, 'kids/kim/topics.json'), [
    { id: 'tp-a', subject: 'fr', name: 'Unité 1', status: 'active', created: '', mergedInto: 'tp-b' },
    { id: 'tp-b', subject: 'fr', name: 'Unité 2', status: 'active', created: '' },
    { id: 'tp-c', subject: 'fr', name: 'Unité 3', status: 'active', created: '', objectives: ['Schon da.'] },
    'broken',
  ]);
  const job = (id: string, topicId: string, goals: unknown, status = 'approved') =>
    write(path.join(home, `kids/kim/inbox/${id}.json`), { id, kind: 'material', status, topicId, result: { goals } });
  await job('job-1', 'tp-a', ['Ich kann zählen.', 7]);
  await job('job-2', 'tp-b', ['ich kann zählen.', 'Ich kann mich vorstellen.', 'Ich kann zahlen.']);
  await job('job-3', 'tp-c', ['Neu.']);
  await job('job-4', 'tp-b', ['Wartet.'], 'waiting');
  await job('job-5', 'tp-b', 'broken');
  await write(path.join(home, 'kids/kim/inbox/job-6.json'), 'broken');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.6', migrations: MIGRATIONS.slice(0, 8), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 8);
  await run(home);
  assert.deepEqual(await read(home, 'profile.json'), { id: 'kim', nickname: 'Kim', about: 'Gymi' });
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(home, 'kids/lea/profile.json'), 'utf8')), {
    id: 'lea',
    nickname: 'Lea',
    about: 'mag Pferde',
  });
  const topics = await read(home, 'topics.json');
  assert.deepEqual(topics[1].objectives, ['Ich kann zählen.', 'Ich kann mich vorstellen.', 'Ich kann zahlen.']);
  assert.equal(topics[0].objectives, undefined);
  assert.deepEqual(topics[2].objectives, ['Schon da.']);
});

test("v9: goals keep their topics and free lines in a scope, the lines as the limit in the kid's words; safe to run twice", async () => {
  const home = await tempDir('v9');
  const file = path.join(home, 'kids/kim/goals.json');
  await write(path.join(home, 'version.json'), { format: 8, app: '1.0.0-alpha.6', migrations: [] });
  await write(file, [
    {
      id: 'g1',
      subject: 'fr',
      kind: 'exam',
      topics: ['Voci S. 72', '', 'Verben'],
      topicIds: ['tp-a'],
      status: 'active',
    },
    { id: 'g2', subject: 'ma', kind: 'topic', topics: [], status: 'active' },
    {
      id: 'g4',
      subject: 'fr',
      kind: 'exam',
      topics: ['famille', 'Zahlen', 'Seite 12'],
      topicLevels: { famille: 'known', Zahlen: 'new', 'tp-old': 'unsure' },
      status: 'active',
    },
    {
      id: 'g3',
      subject: 'fr',
      kind: 'exam',
      scope: { topicIds: ['tp-b'], limit: { text: 'nur Voci', kinds: ['words'] } },
    },
    'broken',
  ]);
  await write(path.join(home, 'kids/lea/goals.json'), 'broken');
  await write(path.join(home, 'kids/kim/topics.json'), [
    { id: 'tp-fam', subject: 'fr', name: 'Famille' },
    { id: 'tp-num', subject: 'ma', name: 'Zahlen' },
  ]);

  const report = await migrate({ home, appVersion: '1.0.0-alpha.7', migrations: MIGRATIONS.slice(0, 9), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 9);
  const first = await fs.readFile(file, 'utf8');
  await MIGRATIONS[8].run({ home, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(file, 'utf8'), first, 'a second run changes nothing');
  const goals = JSON.parse(first);
  assert.deepEqual(goals[0], {
    id: 'g1',
    subject: 'fr',
    kind: 'exam',
    status: 'active',
    scope: { topicIds: ['tp-a'], limit: { text: 'Voci S. 72; Verben' } },
  });
  assert.deepEqual(goals[1].scope, { topicIds: [] });
  assert.equal('topics' in goals[1], false);
  assert.deepEqual(goals[3].scope, { topicIds: ['tp-b'], limit: { text: 'nur Voci', kinds: ['words'] } });
  assert.deepEqual(goals[2].scope, { topicIds: [], limit: { text: 'famille; Zahlen; Seite 12' } });
  assert.deepEqual(
    goals[2].topicLevels,
    { 'tp-fam': 'known' },
    'a level under a line naming a topic of the subject follows its id; the rest goes',
  );
  assert.equal(goals[4], 'broken');
});

test('v10: words and practised tasks move into learning.json, a subject has no level any more; safe to run twice', async () => {
  const home = await tempDir('v10');
  const kim = (file: string) => path.join(home, 'kids/kim', file);
  const read = async (file: string) => JSON.parse(await fs.readFile(kim(file), 'utf8'));
  await write(path.join(home, 'version.json'), { format: 9, app: '1.0.0-alpha.7', migrations: [] });
  await write(kim('flashcards.json'), {
    'w-0': { box: 0, last: null },
    'w-1': { box: 1, last: '2026-12-01' },
    'w-2': { box: 2, last: '2026-12-02' },
    'w-3': { box: 3, last: '2026-12-03' },
    'w-4': { box: 4, last: '2026-12-04' },
    'w-5': { box: 5, last: '2026-12-05' },
    'w-high': { box: 9, last: 7 },
    'w-broken': 'broken',
  });
  await write(kim('subjects.json'), [
    { id: 'fr', name: 'Französisch', level: 3, levelSession: 's', material: 1 },
    { id: 'ma', name: 'Mathe' },
    'broken',
  ]);
  const session = (date: string, ...tasks: unknown[]) =>
    write(kim(`sessions/${date.slice(0, 10)}.json`), { date, tasks });
  await session('2026-12-03T10:00:00.000Z', { taskId: 't-1', correct: true }, { wordId: 'w-1' }, 'broken');
  await session('2026-12-01T10:00:00.000Z', { taskId: 't-1' }, { taskId: 't-2' }, { taskId: 7 });
  await write(kim('sessions/broken.json'), '{ not json');
  await write(path.join(home, 'kids/lea/flashcards.json'), '{ not json');
  await write(path.join(home, 'kids/lea/subjects.json'), 'broken');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.8', migrations: MIGRATIONS.slice(0, 10), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 10);
  const states = await read('learning.json');
  assert.deepEqual(states, {
    'w-0': { box: 1, streak: 0, last: null },
    'w-1': { box: 2, streak: 0, last: '2026-12-01' },
    'w-2': { box: 3, streak: 0, last: '2026-12-02' },
    'w-3': { box: 3, streak: 0, last: '2026-12-03' },
    'w-4': { box: 4, streak: 0, last: '2026-12-04' },
    'w-5': { box: 4, streak: 0, last: '2026-12-05' },
    'w-high': { box: 4, streak: 0, last: null },
    't-1': { box: 1, streak: 0, last: '2026-12-03' },
    't-2': { box: 1, streak: 0, last: '2026-12-01' },
  });
  assert.equal(await exists(kim('flashcards.json')), false);
  assert.deepEqual(await read('subjects.json'), [
    { id: 'fr', name: 'Französisch', material: 1 },
    { id: 'ma', name: 'Mathe' },
    'broken',
  ]);
  assert.equal(await exists(path.join(home, 'kids/lea/flashcards.json')), true, 'a broken file stays for a look');

  await write(kim('learning.json'), { ...states, 'w-1': { box: 4, streak: 2, last: '2026-12-08' } });
  await MIGRATIONS[9].run({ home, legacyHome: null, log: quiet });
  assert.equal((await read('learning.json'))['w-1'].box, 4, 'a second run keeps what changed since');
});

test('v11: tasks, sessions and practices stay as they are; the version only keeps an older app out', async () => {
  const home = await tempDir('v11');
  const tasks = [{ id: 't1', subject: 'ma', question: ['3 · 4'], solutions: ['12'], hint: 'Zähl die Reihen' }];
  await write(path.join(home, 'version.json'), { format: 10, app: '1.0.0-alpha.7', migrations: [] });
  await write(path.join(home, 'kids/kim/tasks.json'), tasks);
  const before = await fs.readFile(path.join(home, 'kids/kim/tasks.json'), 'utf8');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.8', migrations: MIGRATIONS.slice(0, 11), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 11);
  await MIGRATIONS[10].run({ home, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(path.join(home, 'kids/kim/tasks.json'), 'utf8'), before);
});

test('v12: jobs and source notes stay as they are; the version only keeps an older app out', async () => {
  const home = await tempDir('v12');
  const notes = { purposes: { 'm-1': 'Brüche erklären' }, gaps: [], contacts: [] };
  await write(path.join(home, 'version.json'), { format: 11, app: '1.0.0-alpha.8', migrations: [] });
  await write(path.join(home, 'kids/kim/sources.json'), notes);
  const before = await fs.readFile(path.join(home, 'kids/kim/sources.json'), 'utf8');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.9', migrations: MIGRATIONS.slice(0, 12), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 12);
  await MIGRATIONS[11].run({ home, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(path.join(home, 'kids/kim/sources.json'), 'utf8'), before);
});

test('v13: self-ratings move from the goals to ratings.json with the day of the migration; safe to run twice', async () => {
  const home = await tempDir('v13');
  const kim = (f: string) => path.join(home, 'kids/kim', f);
  await write(path.join(home, 'version.json'), { format: 12, app: '1.0.0-alpha.9', migrations: [] });
  await write(kim('topics.json'), [
    { id: 'tp-a', subject: 'fr', name: 'Familie' },
    { id: 'tp-b', subject: 'fr', name: 'Zahlen' },
    { id: 'tp-old', subject: 'fr', name: 'Alt', mergedInto: 'tp-b' },
    { id: 'tp-c', subject: 'fr', name: 'Farben' },
  ]);
  await write(kim('goals.json'), [
    {
      id: 'g-new',
      subject: 'fr',
      kind: 'exam',
      scope: { topicIds: ['tp-a'] },
      topicLevels: { 'tp-a': 'known', 'tp-c': 'super' },
      created: '2026-12-10',
    },
    {
      id: 'g-old',
      subject: 'fr',
      kind: 'exam',
      scope: { topicIds: ['tp-a', 'tp-old'] },
      topicLevels: { 'tp-a': 'new', 'tp-old': 'unsure', 'Freie Zeile': 'new' },
      created: '2026-11-01',
    },
    { id: 'g-plain', subject: 'fr', kind: 'topic', scope: { topicIds: [] } },
    'broken',
  ]);
  await write(kim('ratings.json'), { 'tp-c': { level: 'new', date: '2026-12-01' } });
  await write(path.join(home, 'kids/lea/goals.json'), 'broken');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.9', migrations: MIGRATIONS.slice(0, 13), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 13);
  assert.ok(report.backup, 'a backup was made first');
  const day = today();
  const ratings = JSON.parse(await fs.readFile(kim('ratings.json'), 'utf8'));
  assert.deepEqual(ratings, {
    'tp-c': { level: 'new', date: '2026-12-01' },
    'tp-a': { level: 'known', date: day },
    'tp-b': { level: 'unsure', date: day },
  });
  const goals = JSON.parse(await fs.readFile(kim('goals.json'), 'utf8'));
  assert.equal(
    goals.filter((g: unknown) => typeof g === 'object').some((g: object) => 'topicLevels' in g),
    false,
  );
  assert.equal(goals[3], 'broken');
  const first = [await fs.readFile(kim('ratings.json'), 'utf8'), await fs.readFile(kim('goals.json'), 'utf8')];
  await MIGRATIONS[12].run({ home, legacyHome: null, log: quiet });
  assert.deepEqual(
    [await fs.readFile(kim('ratings.json'), 'utf8'), await fs.readFile(kim('goals.json'), 'utf8')],
    first,
    'a second run changes nothing',
  );
});

test('v14: tasks and jobs stay as they are and the library starts empty; the version only keeps an older app out', async () => {
  const home = await tempDir('v14');
  const tasks = [{ id: 't1', subject: 'ma', question: ['3 · 4'], solutions: ['12'], hint: '' }];
  await write(path.join(home, 'version.json'), { format: 13, app: '1.0.0-alpha.9', migrations: [] });
  await write(path.join(home, 'kids/kim/tasks.json'), tasks);
  const before = await fs.readFile(path.join(home, 'kids/kim/tasks.json'), 'utf8');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.9', migrations: MIGRATIONS.slice(0, 14), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 14);
  await MIGRATIONS[13].run({ home, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(path.join(home, 'kids/kim/tasks.json'), 'utf8'), before);
  assert.equal(await exists(path.join(home, 'representations')), false);
});

test('v17: subject stumbling blocks leave subjects.json and approved jobs get the topic of their content; safe to run twice', async () => {
  const home = await tempDir('v17');
  const kim = (f: string) => path.join(home, 'kids/kim', f);
  const logged: string[] = [];
  await write(path.join(home, 'version.json'), { format: 16, app: '1.0.0-alpha.9', migrations: [] });
  await write(kim('subjects.json'), [
    { id: 'ma', name: 'Mathe', stumblingBlocks: ['Übertrag', 'Lost'], material: 2 },
    { id: 'fr', name: 'Französisch', material: 0 },
  ]);
  await write(kim('topics.json'), [
    { id: 'tp-a', subject: 'ma', name: 'Plus' },
    { id: 'tp-old', subject: 'ma', name: 'Alt', mergedInto: 'tp-a' },
    { id: 'tp-b', subject: 'ma', name: 'Minus' },
  ]);
  await write(kim('tasks.json'), [
    { id: 't1', subject: 'ma', jobId: 'job-1', topicId: 'tp-old' },
    { id: 't2', subject: 'ma', jobId: 'job-2', topicId: 'tp-b' },
  ]);
  const job = (id: string, over: Record<string, unknown>) => ({
    id,
    subjectId: 'ma',
    status: 'approved',
    result: { stumblingBlocks: ['Übertrag'] },
    ...over,
  });
  await write(kim('inbox/job-1.json'), job('job-1', {}));
  await write(kim('inbox/job-2.json'), job('job-2', { topicId: 'tp-b' }));
  await write(kim('inbox/job-3.json'), job('job-3', { status: 'waiting' }));
  await write(kim('inbox/job-4.json'), 'broken');
  await write(kim('inbox/job-5.json'), job('job-5', { result: { stumblingBlocks: ['Lost'] } }));

  const report = await migrate({
    home,
    appVersion: '1.0.0-alpha.9',
    migrations: MIGRATIONS.slice(0, 17),
    log: (m) => logged.push(m),
  });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 17);
  assert.ok(report.backup, 'a backup was made first');
  const read = async (f: string) => JSON.parse(await fs.readFile(kim(f), 'utf8'));
  assert.deepEqual(await read('subjects.json'), [
    { id: 'ma', name: 'Mathe', material: 2 },
    { id: 'fr', name: 'Französisch', material: 0 },
  ]);
  assert.equal((await read('inbox/job-1.json')).topicId, 'tp-a', 'the live topic of its tasks');
  assert.equal((await read('inbox/job-2.json')).topicId, 'tp-b', 'a job with a topic keeps it');
  assert.equal((await read('inbox/job-3.json')).topicId, undefined, 'a job not approved stays as it is');
  assert.equal((await read('inbox/job-5.json')).topicId, undefined, 'a job without content of a topic stays without');
  assert.ok(logged.some((m) => /1 approved job/.test(m)));
  assert.ok(
    logged.some((m) => /1 subject stumbling block/.test(m)),
    'only the count, no content',
  );
  assert.ok(!logged.some((m) => m.includes('Lost')));

  const before = await Promise.all(['subjects.json', 'inbox/job-1.json'].map((f) => fs.readFile(kim(f), 'utf8')));
  await MIGRATIONS[16].run({ home, legacyHome: null, log: quiet });
  const after = await Promise.all(['subjects.json', 'inbox/job-1.json'].map((f) => fs.readFile(kim(f), 'utf8')));
  assert.deepEqual(after, before);
});

test('a folder at v9 gets the learning states and the maths checks in one start', async () => {
  const home = await tempDir('v9-to-v11');
  await write(path.join(home, 'version.json'), { format: 9, app: '1.0.0-alpha.7', migrations: [] });
  await write(path.join(home, 'kids/kim/flashcards.json'), { 'w-1': { box: 1, last: '2026-12-01' } });

  const report = await migrate({ home, appVersion: '1.0.0-alpha.8', migrations: MIGRATIONS.slice(0, 11), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 11);
  const states = JSON.parse(await fs.readFile(path.join(home, 'kids/kim/learning.json'), 'utf8'));
  assert.deepEqual(states, { 'w-1': { box: 2, streak: 0, last: '2026-12-01' } });
});

test('v15: the one photo of a returned worksheet becomes the first page of «scans»; safe to run twice', async () => {
  const home = await tempDir('v15');
  const sheet = (f: string) => path.join(home, 'kids/kim/worksheets', f);
  await write(path.join(home, 'version.json'), { format: 14, app: '1.0.0-alpha.9', migrations: [] });
  await write(sheet('ws-1.json'), { id: 'ws-1', status: 'returned', scan: 'ws-1-scan.jpg', tasks: [] });
  await write(sheet('ws-2.json'), { id: 'ws-2', status: 'created', tasks: [] });
  await write(sheet('ws-3.json'), { id: 'ws-3', status: 'created', scan: 42, tasks: [] });
  await write(sheet('ws-4.json'), 'broken');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.9', migrations: MIGRATIONS.slice(0, 15), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 15);
  assert.ok(report.backup, 'a backup was made first');
  const read = async (f: string) => JSON.parse(await fs.readFile(sheet(f), 'utf8'));
  assert.deepEqual(await read('ws-1.json'), { id: 'ws-1', status: 'returned', scans: ['ws-1-scan.jpg'], tasks: [] });
  assert.deepEqual(await read('ws-2.json'), { id: 'ws-2', status: 'created', tasks: [] });
  assert.deepEqual(await read('ws-3.json'), { id: 'ws-3', status: 'created', tasks: [] });
  assert.equal(await fs.readFile(sheet('ws-4.json'), 'utf8'), 'broken');
  const first = await fs.readFile(sheet('ws-1.json'), 'utf8');
  await MIGRATIONS[14].run({ home, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(sheet('ws-1.json'), 'utf8'), first, 'a second run changes nothing');
});

test('v16: stars stay, the level never sinks below the old one, blocks beaten before are known', async () => {
  const home = await tempDir('v16');
  const kid = (name: string, file: string) => path.join(home, 'kids', name, file);
  const read = async (name: string) => JSON.parse(await fs.readFile(kid(name, 'profile.json'), 'utf8'));
  await write(path.join(home, 'version.json'), { format: 15, app: '1.0.0-alpha.9', migrations: [] });
  await write(kid('kim', 'profile.json'), { id: 'kim', stars: 8000, badges: ['Alles richtig'] });
  await write(kid('lea', 'profile.json'), { id: 'lea', stars: 820, badges: [] });
  await write(kid('lea', 'learning.json'), { 't-1': { box: 3 }, 't-2': { box: 4 }, 't-3': { box: 1 } });
  const wrong = (tag: string, taskId: string) => ({ tag, taskId, correct: false });
  await write(kid('lea', 'sessions/2026-12-01.json'), { tasks: [wrong('Zehner', 't-1'), wrong('Zehner', 't-2')] });
  await write(kid('lea', 'sessions/2026-12-02.json'), { tasks: [wrong('Brüche', 't-3'), wrong('Brüche', 't-3')] });
  await write(kid('lea', 'sessions/broken.json'), '{ not json');
  await write(kid('max', 'profile.json'), '{ not json');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.9', migrations: MIGRATIONS.slice(0, 16), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 16);
  const kim = await read('kim');
  assert.deepEqual([kim.stars, kim.levelFloor, kim.levelFloorStars, kim.badges], [8000, 21, 8000, ['Alles richtig']]);
  const lea = await read('lea');
  assert.deepEqual(
    [lea.stars, lea.levelFloor, lea.levelFloorStars, lea.overcomeBlocks],
    [820, undefined, undefined, ['Zehner']],
  );
  assert.equal(await fs.readFile(kid('max', 'profile.json'), 'utf8'), '{ not json');

  await write(kid('kim', 'profile.json'), { ...kim, stars: 8500, levelFloor: 25 });
  await MIGRATIONS[15].run({ home, legacyHome: null, log: quiet });
  await MIGRATIONS[15].run({ home, legacyHome: null, log: quiet });
  const again = await read('kim');
  assert.deepEqual([again.levelFloor, again.levelFloorStars], [25, 8000], 'a second run keeps the floor and its stars');
  assert.deepEqual((await read('lea')).overcomeBlocks, ['Zehner']);
});

test('v16: a card that fell back before the update keeps the highest box its right answers can have reached', async () => {
  const home = await tempDir('v16-tops');
  const kid = (file: string) => path.join(home, 'kids', 'mia', file);
  const right = (wordId: string) => ({ wordId, correct: true });
  await write(path.join(home, 'version.json'), { format: 15, app: '1.0.0-alpha.9', migrations: [] });
  await write(kid('profile.json'), { id: 'mia', stars: 0, badges: [] });
  await write(kid('learning.json'), {
    'w-1': { box: 1, streak: 0, last: '2026-12-02' },
    'w-2': { box: 2, streak: 0, last: '2026-12-02' },
    'w-3': { box: 1, streak: 0, last: '2026-12-02', top: 4 },
    'w-4': 'broken',
  });
  await write(kid('sessions/2026-12-01.json'), {
    tasks: [...Array.from({ length: 7 }, () => right('w-1')), right('w-2'), right('w-2'), right('w-2'), right('w-3')],
  });
  await write(kid('sessions/2026-12-02.json'), { tasks: [{ wordId: 'w-1', correct: false }] });

  const report = await migrate({ home, appVersion: '1.0.0-alpha.9', migrations: MIGRATIONS.slice(0, 16), log: quiet });
  assert.equal(report.failed, undefined);
  const expected = {
    'w-1': { box: 1, streak: 0, last: '2026-12-02', top: 3 },
    'w-2': { box: 2, streak: 0, last: '2026-12-02' },
    'w-3': { box: 1, streak: 0, last: '2026-12-02', top: 4 },
    'w-4': 'broken',
  };
  const states = async () => JSON.parse(await fs.readFile(kid('learning.json'), 'utf8'));
  assert.deepEqual(await states(), expected);
  await MIGRATIONS[15].run({ home, legacyHome: null, log: quiet });
  assert.deepEqual(await states(), expected, 'a second run changes nothing');
});

test('v18: plans stay as they are; the version only keeps an older app away from the final pass', async () => {
  const home = await tempDir('v18');
  const goals = {
    goals: [{ id: 'g-1', title: 'Prüfung', subject: 'fr', kind: 'exam', targetDate: '2026-12-12', status: 'active' }],
    plan: [{ id: 's-1', goalId: 'g-1', date: '2026-12-10', minutes: 15, kind: 'review', status: 'open' }],
  };
  await write(path.join(home, 'version.json'), { format: 17, app: '1.0.0-alpha.9', migrations: [] });
  await write(path.join(home, 'kids/kim/goals.json'), goals);
  const before = await fs.readFile(path.join(home, 'kids/kim/goals.json'), 'utf8');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.9', migrations: MIGRATIONS.slice(0, 18), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [17, 18]);
  assert.ok(report.backup, 'a backup is made first');
  assert.equal(await fs.readFile(path.join(home, 'kids/kim/goals.json'), 'utf8'), before);
  await MIGRATIONS[17].run({ home, legacyHome: null, log: quiet });
  assert.equal(
    await fs.readFile(path.join(home, 'kids/kim/goals.json'), 'utf8'),
    before,
    'a second run changes nothing',
  );
});

test('v19: jobs and plans stay as they are; the version only keeps an older app away from lessons', async () => {
  const home = await tempDir('v19');
  const jobs = [{ id: 'j-1', kind: 'material', file: 'a.png', subjectId: 'ma', status: 'waiting' }];
  await write(path.join(home, 'version.json'), { format: 18, app: '1.0.0-alpha.9', migrations: [] });
  await write(path.join(home, 'kids/kim/jobs.json'), jobs);
  const before = await fs.readFile(path.join(home, 'kids/kim/jobs.json'), 'utf8');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.10', migrations: MIGRATIONS.slice(0, 19), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [18, 19]);
  assert.ok(report.backup, 'a backup is made first');
  assert.equal(await fs.readFile(path.join(home, 'kids/kim/jobs.json'), 'utf8'), before);
  await MIGRATIONS[18].run({ home, legacyHome: null, log: quiet });
  assert.equal(
    await fs.readFile(path.join(home, 'kids/kim/jobs.json'), 'utf8'),
    before,
    'a second run changes nothing',
  );
});

test('v20: jobs and lessons stay as they are; the version only keeps an older app away from reference sheets', async () => {
  const home = await tempDir('v20');
  const lessons = [{ id: 'l-1', subject: 'ma', topicId: 'tp-a', jobId: 'j-1', title: 'Brüche', blocks: [] }];
  await write(path.join(home, 'version.json'), { format: 19, app: '1.0.0-alpha.10', migrations: [] });
  await write(path.join(home, 'kids/kim/lessons.json'), lessons);
  const before = await fs.readFile(path.join(home, 'kids/kim/lessons.json'), 'utf8');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.11', migrations: MIGRATIONS.slice(0, 20), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [19, 20]);
  assert.ok(report.backup, 'a backup is made first');
  assert.equal(await fs.readFile(path.join(home, 'kids/kim/lessons.json'), 'utf8'), before);
  await MIGRATIONS[19].run({ home, legacyHome: null, log: quiet });
  assert.equal(
    await fs.readFile(path.join(home, 'kids/kim/lessons.json'), 'utf8'),
    before,
    'a second run changes nothing',
  );
});

test('v21: the Claude model moves into the list of agents, every other field stays', async () => {
  const settingsOf = async (home: string) => JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8'));
  const home = await tempDir('v21');
  const old = { mode: 'kids', model: 'opus', theme: 'dark', updates: { auto: false }, future: 1 };
  await write(path.join(home, 'version.json'), { format: 20, app: '1.0.0-alpha.10', migrations: [] });
  await write(path.join(home, 'settings.json'), old);

  const report = await migrate({ home, appVersion: '1.0.0-alpha.11', migrations: MIGRATIONS.slice(0, 21), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [20, 21]);
  assert.ok(report.backup, 'a backup is made first');
  const moved = {
    mode: 'kids',
    theme: 'dark',
    updates: { auto: false },
    future: 1,
    agents: [{ id: 'claude', enabled: true, model: 'opus' }],
  };
  assert.deepEqual(await settingsOf(home), moved);
  await MIGRATIONS[20].run({ home, legacyHome: null, log: quiet });
  assert.deepEqual(await settingsOf(home), moved, 'a second run changes nothing');

  const noModel = await tempDir('v21b');
  await write(path.join(noModel, 'settings.json'), { mode: 'adults' });
  await MIGRATIONS[20].run({ home: noModel, legacyHome: null, log: quiet });
  assert.deepEqual(await settingsOf(noModel), { mode: 'adults' });

  const both = await tempDir('v21c');
  const list = [{ id: 'claude', enabled: true, model: 'haiku' }];
  await write(path.join(both, 'settings.json'), { model: 'opus', agents: list });
  await MIGRATIONS[20].run({ home: both, legacyHome: null, log: quiet });
  assert.deepEqual(await settingsOf(both), { agents: list }, 'a list that is already there wins');

  const broken = await tempDir('v21d');
  await write(path.join(broken, 'settings.json'), '{ broken');
  await MIGRATIONS[20].run({ home: broken, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(path.join(broken, 'settings.json'), 'utf8'), '{ broken');

  const empty = await tempDir('v21e');
  await MIGRATIONS[20].run({ home: empty, legacyHome: null, log: quiet });
  assert.equal(await exists(path.join(empty, 'settings.json')), false, 'a new folder gets no settings.json');
});

test('v22: a drawn picture or a photo as profile picture is kept in avatars.json, a gallery avatar is not; safe to run twice', async () => {
  const home = await tempDir('v22');
  const kid = (id: string, f: string) => path.join(home, 'kids', id, f);
  const avatarsOf = async (id: string) => JSON.parse(await fs.readFile(kid(id, 'avatars.json'), 'utf8'));
  const drawn = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg><circle r="3"/></svg>');
  const photo = 'data:image/jpeg;base64,AAAA';
  const gallery = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(AVATAR_GALLERY[0].avatars[0].svg);
  await write(path.join(home, 'version.json'), { format: 21, app: '1.0.0-alpha.11', migrations: [] });
  await write(kid('kim', 'profile.json'), { id: 'kim', avatar: drawn, created: '2026-11-01T08:00:00.000Z' });
  await write(kid('lea', 'profile.json'), { id: 'lea', avatar: photo });
  await write(kid('lea', 'avatars.json'), [
    { id: 'av-1', picture: drawn, name: 'Fuchs', source: 'drawn', created: '2026-12-01' },
  ]);
  await write(kid('mia', 'profile.json'), { id: 'mia', avatar: gallery });
  await write(kid('noa', 'profile.json'), { id: 'noa', avatar: '🦊' });
  await write(kid('ola', 'profile.json'), '{ broken');
  await fs.mkdir(path.join(home, 'kids', 'pia'), { recursive: true });

  const report = await migrate({ home, appVersion: '1.0.0-alpha.11', migrations: MIGRATIONS.slice(0, 22), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [21, 22]);
  assert.ok(report.backup, 'a backup is made first');
  assert.deepEqual(await avatarsOf('kim'), [
    { id: 'av-migrated-1', picture: drawn, name: 'Mein Bild', source: 'drawn', created: '2026-11-01T08:00:00.000Z' },
  ]);
  const lea = [
    { id: 'av-migrated-1', picture: photo, name: 'Foto', source: 'photo', created: '' },
    { id: 'av-1', picture: drawn, name: 'Fuchs', source: 'drawn', created: '2026-12-01' },
  ];
  assert.deepEqual(await avatarsOf('lea'), lea, 'the photo goes on top of the pictures already kept');
  for (const id of ['mia', 'noa', 'ola', 'pia'])
    assert.equal(await exists(kid(id, 'avatars.json')), false, `${id} has no own picture`);

  await MIGRATIONS[21].run({ home, legacyHome: null, log: quiet });
  assert.equal((await avatarsOf('kim')).length, 1, 'a second run adds nothing');
  assert.deepEqual(await avatarsOf('lea'), lea);

  const empty = await tempDir('v22b');
  await MIGRATIONS[21].run({ home: empty, legacyHome: null, log: quiet });
  assert.equal(await exists(path.join(empty, 'kids')), false);
});

test('v23: the old skill folders go away, the data stays, the backup skips them, and a second run is fine', async () => {
  const home = await tempDir('v23');
  await write(path.join(home, 'version.json'), { format: 22, app: '1.0.0-alpha.12', migrations: [] });
  await write(path.join(home, 'kids/kim/profile.json'), { id: 'kim' });
  await write(path.join(home, 'claude-plugin/skills/companion/SKILL.md'), 'x');
  await fs.symlink(path.join(home, 'python'), path.join(home, 'claude-plugin/skills/companion/.venv'));
  await write(path.join(home, '.claude/skills/old/SKILL.md'), 'x');
  await write(path.join(home, 'agent-skills/.agents/skills/companion/SKILL.md'), 'x');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.12', migrations: MIGRATIONS.slice(0, 23), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [22, 23]);
  assert.ok(report.backup, 'a backup is made first');
  for (const rebuilt of ['claude-plugin', 'agent-skills'])
    assert.equal(await exists(path.join(report.backup, rebuilt)), false, `the backup skips ${rebuilt}`);
  assert.ok(await exists(path.join(report.backup, 'kids/kim/profile.json')));
  assert.equal(await exists(path.join(home, 'claude-plugin')), false);
  assert.equal(await exists(path.join(home, '.claude/skills')), false);
  assert.ok(await exists(path.join(home, 'kids/kim/profile.json')));

  await MIGRATIONS[22].run({ home, legacyHome: null, log: quiet });
  assert.ok(await exists(path.join(home, 'kids/kim/profile.json')), 'a second run changes nothing');
});

test('v24: worksheets stay as they are; the version only keeps an older app away from added photos', async () => {
  const home = await tempDir('v24');
  const sheetFile = path.join(home, 'kids/kim/worksheets/ws-a.json');
  await write(path.join(home, 'version.json'), { format: 23, app: '1.0.0-alpha.11', migrations: [] });
  await write(sheetFile, { id: 'ws-a', code: 'A1', status: 'checked', scans: ['ws-a-scan.jpg'], tasks: [] });
  const before = await fs.readFile(sheetFile, 'utf8');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.12', migrations: MIGRATIONS.slice(0, 24), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [23, 24]);
  assert.ok(report.backup, 'a backup is made first');
  assert.equal(await fs.readFile(sheetFile, 'utf8'), before);
  await MIGRATIONS[23].run({ home, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(sheetFile, 'utf8'), before, 'a second run changes nothing');
});

test('v25: notes and sheets stay as they are; the version only keeps an older app away from sheet feedback', async () => {
  const home = await tempDir('v25');
  const notesFile = path.join(home, 'kids/kim/notes.json');
  await write(path.join(home, 'version.json'), { format: 24, app: '1.0.0-alpha.11', migrations: [] });
  await write(notesFile, [{ id: 'n-1', text: 'Lernt am Morgen.', by: 'parents', created: 'd', updated: 'd' }]);
  const before = await fs.readFile(notesFile, 'utf8');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.12', migrations: MIGRATIONS.slice(0, 25), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [24, 25]);
  assert.ok(report.backup, 'a backup is made first');
  assert.equal(await fs.readFile(notesFile, 'utf8'), before);
  await MIGRATIONS[24].run({ home, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(notesFile, 'utf8'), before, 'a second run changes nothing');
});

test('v26: the list of agents gets Antigravity, switched off; every other field stays; safe to run twice', async () => {
  const settingsOf = async (home: string) => JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8'));
  const claude = { id: 'claude', enabled: true, model: 'opus', effort: 'high', future: 1 };
  const antigravity = { id: 'antigravity', enabled: false };
  const home = await tempDir('v26');
  await write(path.join(home, 'version.json'), { format: 25, app: '1.0.0-alpha.11', migrations: [] });
  await write(path.join(home, 'settings.json'), { mode: 'kids', agents: [claude], future: 1 });

  const report = await migrate({ home, appVersion: '1.0.0-alpha.12', migrations: MIGRATIONS.slice(0, 26), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [25, 26]);
  assert.ok(report.backup, 'a backup is made first');
  assert.deepEqual((await settingsOf(report.backup)).agents, [claude], 'the backup holds the old list');
  const migrated = { mode: 'kids', agents: [claude, antigravity], future: 1 };
  assert.deepEqual(await settingsOf(home), migrated);
  await MIGRATIONS[25].run({ home, legacyHome: null, log: quiet });
  assert.deepEqual(await settingsOf(home), migrated, 'a second run changes nothing');

  const chosen = { ...antigravity, enabled: true, model: 'gemini-9-pro' };
  for (const settings of [
    { mode: 'adults' },
    { agents: 'broken' },
    { agents: [] },
    { agents: [null] },
    { agents: [chosen, claude] },
  ]) {
    const untouched = await tempDir('v26b');
    await write(path.join(untouched, 'settings.json'), settings);
    await MIGRATIONS[25].run({ home: untouched, legacyHome: null, log: quiet });
    assert.deepEqual(await settingsOf(untouched), settings);
  }

  const broken = await tempDir('v26c');
  await write(path.join(broken, 'settings.json'), '{ broken');
  await MIGRATIONS[25].run({ home: broken, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(path.join(broken, 'settings.json'), 'utf8'), '{ broken');

  const empty = await tempDir('v26d');
  await MIGRATIONS[25].run({ home: empty, legacyHome: null, log: quiet });
  assert.equal(await exists(path.join(empty, 'settings.json')), false, 'a new folder gets no settings.json');
});

test('v27: a finished job names Claude as its agent; running and broken jobs stay; safe to run twice', async () => {
  const home = await tempDir('v27');
  const file = (name: string) => path.join(home, 'kids', 'kim', 'inbox', name);
  const read = async (name: string) => JSON.parse(await fs.readFile(file(name), 'utf8'));
  const timing = { kind: 'material', pages: 1, files: 1, totalMs: 5, steps: [], outcome: 'read', attempts: 1 };
  const done = { id: 'job-1', status: 'waiting', timing, future: 1 };
  const running = { id: 'job-2', status: 'running', run: { step: 'starting' } };
  const switched = {
    id: 'job-3',
    status: 'approved',
    timing: { ...timing, agent: 'antigravity', insteadOf: 'claude' },
  };
  await write(path.join(home, 'version.json'), { format: 26, app: '1.0.0-alpha.12', migrations: [] });
  await write(file('job-1.json'), done);
  await write(file('job-2.json'), running);
  await write(file('job-3.json'), switched);
  await write(file('job-4.json'), '{ broken');

  const report = await migrate({ home, appVersion: '1.0.0-alpha.13', migrations: MIGRATIONS.slice(0, 27), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [26, 27]);
  assert.ok(report.backup, 'a backup is made first');
  await MIGRATIONS[26].run({ home, legacyHome: null, log: quiet });
  assert.deepEqual(await read('job-1.json'), { ...done, timing: { ...timing, agent: 'claude' } });
  assert.deepEqual(await read('job-2.json'), running);
  assert.deepEqual(await read('job-3.json'), switched);
  assert.equal(await fs.readFile(file('job-4.json'), 'utf8'), '{ broken');

  const empty = await tempDir('v27b');
  await MIGRATIONS[26].run({ home: empty, legacyHome: null, log: quiet });
});

test('v28: jobs stay as they are; the version only keeps an older app out of a homework photo', async () => {
  const home = await tempDir('v28');
  const file = path.join(home, 'kids/kim/inbox/job-1.json');
  await write(path.join(home, 'version.json'), { format: 27, app: '1.0.0-alpha.12', migrations: [] });
  await write(file, { id: 'job-1', kind: 'material', status: 'waiting' });
  const before = await fs.readFile(file, 'utf8');
  const report = await migrate({ home, appVersion: '1.0.0-alpha.13', migrations: MIGRATIONS.slice(0, 28), log: quiet });
  assert.equal(report.failed, undefined);
  assert.equal(report.to, 28);
  await MIGRATIONS[27].run({ home, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(file, 'utf8'), before);
});

test('v29: the list of agents gets Codex, switched off; every other field stays; safe to run twice', async () => {
  const settingsOf = async (home: string) => JSON.parse(await fs.readFile(path.join(home, 'settings.json'), 'utf8'));
  const run = (home: string) => MIGRATIONS[28].run({ home, legacyHome: null, log: quiet });
  const claude = { id: 'claude', enabled: true, model: 'opus', future: 1 };
  const antigravity = { id: 'antigravity', enabled: true };
  const codex = { id: 'codex', enabled: false };
  const home = await tempDir('v29');
  await write(path.join(home, 'version.json'), { format: 28, app: '1.0.0-alpha.12', migrations: [] });
  await write(path.join(home, 'settings.json'), { mode: 'kids', agents: [antigravity, claude], future: 1 });

  const report = await migrate({ home, appVersion: '1.0.0-alpha.13', migrations: MIGRATIONS.slice(0, 29), log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [28, 29]);
  assert.ok(report.backup, 'a backup is made first');
  assert.deepEqual((await settingsOf(report.backup)).agents, [antigravity, claude], 'the backup holds the old list');
  const migrated = { mode: 'kids', agents: [antigravity, claude, codex], future: 1 };
  assert.deepEqual(await settingsOf(home), migrated);
  await run(home);
  assert.deepEqual(await settingsOf(home), migrated, 'a second run changes nothing');

  const chosen = { ...codex, enabled: true, model: 'gpt-6-luna' };
  for (const settings of [
    { mode: 'adults' },
    { agents: 'broken' },
    { agents: [] },
    { agents: [null] },
    { agents: [chosen, claude] },
  ]) {
    const untouched = await tempDir('v29b');
    await write(path.join(untouched, 'settings.json'), settings);
    await run(untouched);
    assert.deepEqual(await settingsOf(untouched), settings);
  }

  const broken = await tempDir('v29c');
  await write(path.join(broken, 'settings.json'), '{ broken');
  await run(broken);
  assert.equal(await fs.readFile(path.join(broken, 'settings.json'), 'utf8'), '{ broken');

  const empty = await tempDir('v29d');
  await run(empty);
  assert.equal(await exists(path.join(empty, 'settings.json')), false, 'a new folder gets no settings.json');
});

test('v30: known subjects get their languages, words and tasks their tags; nothing else changes; safe to run twice', async () => {
  const home = await tempDir('v30');
  const file = (name: string, kid = 'kim') => path.join(home, 'kids', kid, name);
  const read = async (name: string) => JSON.parse(await fs.readFile(file(name), 'utf8'));
  const word = (id: string, subject: string, question: string, answer: string) => ({
    id,
    subject,
    question,
    answer,
    future: 1,
  });
  const task = (id: string, subject: string, kind: string, solutions: unknown) => ({ id, subject, kind, solutions });
  const own = [{ tag: 'en-US', name: 'Englisch' }];
  const states = { 'w-1': { box: 3, streak: 1, last: '2026-12-01' } };
  await write(path.join(home, 'version.json'), { format: 29, app: '1.0.0-alpha.12', migrations: [] });
  await write(file('subjects.json'), [
    { id: 'fr', name: 'Französisch', future: 1 },
    { id: 'englisch', name: ' englisch ', languages: own },
    { id: 'ma', name: 'Mathe' },
    { id: 'chor', name: 'Chorsprache' },
    'broken',
  ]);
  await write(file('words.json'), [
    word('w-1', 'fr', 'der Wald|das Holz', 'le bois'),
    word('w-2', 'chor', 'der Wald', 'silva'),
    { ...word('w-3', 'fr', 'der See', 'le lac'), answerLang: 'fr-CH' },
    null,
  ]);
  await write(file('tasks.json'), [
    task('t-1', 'fr', 'word', ['Les bois']),
    task('t-2', 'fr', 'choice', ['Das Holz']),
    task('t-3', 'ma', 'word', ['Summe']),
    task('t-4', 'fr', 'number', ['3']),
    task('t-5', 'fr', 'word', 'broken'),
  ]);
  await write(file('learning.json'), states);

  const report = await migrate({ home, appVersion: '1.0.0-alpha.13', migrations: MIGRATIONS, log: quiet });
  assert.equal(report.failed, undefined);
  assert.deepEqual([report.from, report.to], [29, 30]);
  assert.ok(report.backup, 'a backup is made first');

  const subjects = await read('subjects.json');
  assert.deepEqual(
    [subjects[0].languages[0].tag, subjects[0].languages[0].name, subjects[0].future],
    ['fr-FR', 'Französisch', 1],
  );
  assert.deepEqual(subjects[0].languages[0].articles[1], ['mon', 'ma', 'mes']);
  assert.deepEqual(subjects.slice(1), [
    { id: 'englisch', name: ' englisch ', languages: own },
    { id: 'ma', name: 'Mathe' },
    { id: 'chor', name: 'Chorsprache' },
    'broken',
  ]);
  const words = await read('words.json');
  assert.deepEqual(words, [
    { ...word('w-1', 'fr', 'der Wald|das Holz', 'le bois'), questionLang: 'de-CH', answerLang: 'fr-FR' },
    word('w-2', 'chor', 'der Wald', 'silva'),
    { ...word('w-3', 'fr', 'der See', 'le lac'), answerLang: 'fr-CH', questionLang: 'de-CH' },
    null,
  ]);
  const tasks = (await read('tasks.json')) as { id: string; answerLang?: string }[];
  assert.deepEqual(
    tasks.map((t) => [t.id, t.answerLang]),
    [
      ['t-1', 'fr-FR'],
      ['t-2', undefined],
      ['t-3', undefined],
      ['t-4', undefined],
      ['t-5', 'fr-FR'],
    ],
    'a task that asks for the German side of a word is not tagged',
  );
  assert.deepEqual(await read('learning.json'), states);

  await MIGRATIONS[29].run({ home, legacyHome: null, log: quiet });
  assert.deepEqual(
    [await read('subjects.json'), await read('words.json'), await read('tasks.json')],
    [subjects, words, tasks],
  );

  const other = await tempDir('v30b');
  await write(path.join(other, 'kids/kim/subjects.json'), '{ broken');
  await MIGRATIONS[29].run({ home: other, legacyHome: null, log: quiet });
  assert.equal(await fs.readFile(path.join(other, 'kids/kim/subjects.json'), 'utf8'), '{ broken');
  const empty = await tempDir('v30c');
  await MIGRATIONS[29].run({ home: empty, legacyHome: null, log: quiet });
});
