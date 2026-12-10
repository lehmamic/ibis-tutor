// migrations.test.ts – The data folder from an older version must come up to date at the start,
// and Ibis must never crash because of it.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { MIGRATIONS } from '../src/main/infrastructure/persistence/migrations/index.ts';
import {
  checkMigrations,
  migrate,
  type Migration,
  readVersion,
} from '../src/main/infrastructure/persistence/migrations/runner.ts';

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
  // a backup of the old folder was made before
  assert.ok(report.backup && (await exists(path.join(report.backup, 'kids/kim/profile.json'))));
  assert.equal(JSON.parse(await fs.readFile(path.join(report.backup!, 'version.json'), 'utf8')).format, 1);

  // the second start has nothing to do
  ran.length = 0;
  const again = await migrate({ home, appVersion: '1.0.0-alpha.3', migrations: list, log: quiet });
  assert.deepEqual(ran, []);
  assert.equal(again.backup, null);
});

test('a failing migration stops the row, does not crash, and runs again at the next start', async () => {
  const home = await tempDir('fail');
  await write(path.join(home, 'parents.json'), { hash: 'x' }); // a folder with data (a new one would skip all)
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

  // no folder at all, and no old folder either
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

  // a later version brings migration 4: only that one runs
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

  // an empty folder the parents chose, with only the copied skills and a broken version.json, is new too
  const chosen = await tempDir('chosen');
  await write(path.join(chosen, 'claude-plugin/skills/x.md'), 'x');
  await write(path.join(chosen, 'version.json'), '{ not json');
  ran.length = 0;
  await migrate({ home: chosen, appVersion: '1.2.0', migrations: list, log: quiet });
  assert.deepEqual(ran, []);
  assert.equal((await readVersion(chosen)).format, 3);

  // a folder the parents just chose with "use" holds only an empty kids/: also new
  const used = await tempDir('used');
  await fs.mkdir(path.join(used, 'kids'));
  await write(path.join(used, 'kids/.DS_Store'), 'x'); // the parents had a look in the Finder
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
  await fs.mkdir(path.join(home, 'backups', '9999-from-the-future-v0'), { recursive: true }); // the clock was set back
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
  assert.deepEqual(ran, [1, 2]); // the normal way: the migrations run, no shortcut for new folders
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
  await fs.chmod(old, 0o555); // its files cannot be deleted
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
  // a wrong list of migrations (a bug in the app)
  const home = await tempDir('nothrow');
  const wrong = await migrate({
    home,
    appVersion: '1.0.0',
    migrations: [{ version: 2, name: 'x', run: async () => {} }],
    log: quiet,
  });
  assert.match(wrong.failed!.error, /expected 1/);
  assert.equal(wrong.failed!.version, undefined); // no migration ran, so none is blamed

  // the data folder is a file: nothing can be written
  const file = path.join(home, 'a-file');
  await write(file, 'x');
  const blocked = await migrate({ home: file, appVersion: '1.0.0', migrations: MIGRATIONS, log: quiet });
  assert.ok(blocked.failed);

  // the backup cannot be made: no migration touches the data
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

  // version.json cannot be written after a migration: the row stops, nothing is thrown
  const noWrite = await tempDir('nowrite');
  await write(path.join(noWrite, 'parents.json'), { hash: 'x' });
  const list: Migration[] = [
    {
      version: 1,
      name: 'blocks version.json',
      run: async () => {
        await fs.mkdir(path.join(noWrite, 'version.json', 'x'), { recursive: true });
      },
    }, // a folder where the file should be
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
    await new Promise((r) => setTimeout(r, 5)); // backups are named after the time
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
  }); // the app as shipped with v1
  assert.equal(report.to, 1);
  assert.equal(report.failed, undefined);
  assert.ok(await exists(path.join(home, 'kids/kim/profile.json')));
  assert.ok(await exists(path.join(home, 'parents.json')));
  assert.equal(await exists(legacyHome), false);
  assert.equal((await readVersion(home)).format, 1);

  // safe to run twice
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

  // both have data: the new folder wins, the old one stays untouched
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

  // an old folder with a kid (format v1)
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

  // only a password, and a settings.json with other fields: they stay
  const withPassword = await tempDir('v2b');
  await write(path.join(withPassword, 'parents.json'), { hash: 'x' });
  await write(path.join(withPassword, 'settings.json'), { model: 'opus' });
  await run(withPassword);
  assert.deepEqual(await settingsOf(withPassword), { model: 'opus', mode: 'kids' });

  // a mode that is already there is never changed, also when it runs twice
  const adults = await tempDir('v2c');
  await write(path.join(adults, 'kids/sam/profile.json'), { id: 'sam' });
  await write(path.join(adults, 'settings.json'), { mode: 'adults' });
  await run(adults);
  await run(adults);
  assert.equal((await settingsOf(adults)).mode, 'adults');

  // a broken settings.json does not crash; a new, empty folder gets no settings.json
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

  // adults from alpha.4 with profiles (format v2): the one practised last keeps its data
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

  // running twice changes nothing, also when a profile is added
  await write(path.join(adults, 'kids/aaa/profile.json'), { id: 'aaa', created: '2026-01-01', lastDay: '2026-12-01' });
  await run(adults);
  assert.equal((await settingsOf(adults)).adultProfile, 'zoe-2');

  // nobody practised yet: the oldest, and a profile without dates is never first
  const unused = await tempDir('v3e');
  await write(path.join(unused, 'settings.json'), { mode: 'adults' });
  await write(path.join(unused, 'kids/a/profile.json'), { id: 'a' });
  await write(path.join(unused, 'kids/b/profile.json'), { id: 'b', created: '2026-05-01' });
  await write(path.join(unused, 'kids/c/profile.json'), { id: 'c', created: '2026-01-01' });
  await run(unused);
  assert.equal((await settingsOf(unused)).adultProfile, 'c');

  // kids, adults without a profile, and a broken settings.json are left alone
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
  await write(path.join(home, 'kids/lou/ibis-chat.json'), [{ from: 'ibis', text: 'Hallo Lou' }]); // only a greeting
  await write(path.join(home, 'kids/max/ibis-chat.json'), '{ kaputt'); // broken
  await write(path.join(home, 'kids/kim/journal.jsonl'), '{}\n');
  await write(path.join(home, 'kids/sam/profile.json'), { id: 'sam' }); // a kid without a chat file
  const report = await migrate({ home, appVersion: '1.0.0-alpha.5', migrations: MIGRATIONS.slice(0, 4), log: quiet });
  assert.equal(report.to, 4);
  assert.equal(report.failed, undefined);
  assert.equal(await exists(path.join(home, 'kids/kim/ibis-chat.json')), false);
  assert.equal(await exists(path.join(home, 'kids/lou/ibis-chat.json')), false);
  assert.equal(await exists(path.join(home, 'kids/max/ibis-chat.json')), false);
  // the last chat of kim is kept in the journal (after the line that was there), lou's greeting and max's broken file are not
  const journal = (await fs.readFile(path.join(home, 'kids/kim/journal.jsonl'), 'utf8')).trim().split('\n');
  assert.equal(journal.length, 2);
  assert.match(
    JSON.parse(journal[1]).text,
    /^Last chat before the update .*: Ibis: Hallo \| Kind: Morgen ist Prüfung$/,
  );
  assert.equal(await exists(path.join(home, 'kids/lou/journal.jsonl')), false);
  assert.equal(await exists(path.join(home, 'kids/max/journal.jsonl')), false);
  assert.ok(await exists(path.join(home, 'kids/sam/profile.json')));
  assert.ok(report.backup && (await exists(path.join(report.backup, 'kids/kim/ibis-chat.json')))); // still in the backup

  // twice is fine (also when the app stopped between journal and delete), and so is a folder without kids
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
  ]); // Musik has nothing: no topic
  assert.ok(
    topics.every((t: { fromMaterial?: boolean }) => t.fromMaterial),
    'made by the app: removed once empty, keeps no subject alive',
  );
  assert.deepEqual(
    (await read(home, 'tasks.json')).map((t: { topicId?: string }) => t.topicId),
    ['tp-ma-bisher', 'tp-fr-bisher', undefined],
  );
  assert.equal((await read(home, 'words.json'))[0].topicId, 'tp-fr-bisher');
  // the topic of material lives in its job; the entry keeps only where it came from
  assert.equal((await read(home, 'inbox/job-1.json')).topicId, 'tp-ma-bisher');
  assert.equal((await read(home, 'inbox/job-2.json')).topicId, undefined); // waiting: gets its topic on approval
  assert.equal((await read(home, 'inbox/job-3.json')).topicId, undefined); // a checked worksheet is no material of a topic
  assert.deepEqual(Object.keys((await read(home, 'material.json'))[0]).sort(), [
    'created',
    'file',
    'id',
    'jobId',
    'source',
  ]);

  // a second run (e.g. after a crash) adds nothing twice and keeps a renamed topic
  topics[0].name = 'Dezimalzahlen';
  await write(path.join(home, 'kids/kim/topics.json'), topics);
  await run(home);
  const again = await read(home, 'topics.json');
  assert.equal(again.length, 2);
  assert.equal(again[0].name, 'Dezimalzahlen');

  // broken or missing files do not crash
  const broken = await tempDir('v5b');
  await write(path.join(broken, 'kids/kim/subjects.json'), '{ not json');
  await write(path.join(broken, 'kids/kim/tasks.json'), [{ id: 't1', subject: 'ma' }]);
  await run(broken);
  assert.equal(await exists(path.join(broken, 'kids/kim/topics.json')), false);
  await run(await tempDir('v5c')); // no kids folder at all

  // subject ids that look alike after cleaning still get their own topic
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
  // an older version kept this material only in the inbox; its words and tasks know it only by the title
  await write(path.join(home, 'kids/kim/inbox/job-1.json'), {
    id: 'job-1',
    file: '1.jpg',
    subjectId: 'fr',
    subject: 'Französisch',
    title: 'Unité 2',
    status: 'approved',
    created: '2026-10-01',
  });
  // two jobs with the same title: their items cannot be told apart and stay without a job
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
  await run(home); // twice is fine
  const material = await read(home, 'material.json');
  assert.deepEqual(material, [{ id: 'm-job-1', source: 'file', file: '1.jpg', jobId: 'job-1', created: '2026-10-01' }]);
  assert.equal((await read(home, 'inbox/job-1.json')).materialId, 'm-job-1');
  const [w1] = await read(home, 'words.json');
  assert.deepEqual([w1.jobId, w1.materialId, w1.topicId], ['job-1', 'm-job-1', 'tp-fr-bisher']);
  const [t1, t2] = await read(home, 'tasks.json');
  assert.deepEqual([t1.jobId, t1.materialId], ['job-1', 'm-job-1']);
  assert.equal(t2.jobId, undefined); // the title is not unique: no guess
  assert.equal(t2.topicId, 'tp-fr-bisher'); // it still belongs to the subject's topic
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
  // a sheet printed before the update: its task copies get their task's topic (a variant its base's), so it still does its step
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

  // broken or missing files do not crash
  const broken = await tempDir('v6b');
  await write(path.join(broken, 'kids/kim/goals.json'), '{ not json');
  await write(path.join(broken, 'kids/kim/plan.json'), [null, 3]);
  await run(broken);
  await run(await tempDir('v6c')); // no kids folder at all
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
  }); // very old: no kind, no entry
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
  await run(home); // twice is fine
  assert.deepEqual(await read(home, 'material.json'), [
    { id: 'm1', source: 'file', files: ['1-a.jpg'], jobId: 'job-1', created: '2026-10-01' },
    { id: 'm2', source: 'text', text: 'Brüche', jobId: 'job-2', created: '2026-10-02' },
    'broken',
  ]);
  const one = await read(home, 'inbox/job-1.json');
  assert.deepEqual([one.file, 'batch' in one, one.status], ['', false, 'waiting']); // its files are in material.json
  const three = await read(home, 'inbox/job-3.json');
  assert.deepEqual([three.kind, three.file], ['material', '3-c.jpg']); // no entry: it keeps its file
  assert.equal((await read(home, 'inbox/job-4.json')).file, 's1-scan.jpg'); // a worksheet scan is no material

  await run(await tempDir('v7b')); // no kids folder at all
  const broken = await tempDir('v7c');
  await write(path.join(broken, 'kids/kim/material.json'), '{ not json');
  await write(path.join(broken, 'kids/kim/inbox/job-1.json'), '{ not json');
  await run(broken);
});
