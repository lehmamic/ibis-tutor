// migrations.test.ts – The data folder from an older version must come up to date at the start,
// and Ibis must never crash because of it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { MIGRATIONS } from "../src/main/migrations/index.ts";
import { checkMigrations, migrate, readVersion, type Migration } from "../src/main/migrations/runner.ts";

const quiet = () => {};
const tempDir = (name: string) => fs.mkdtemp(path.join(os.tmpdir(), `ibis-mig-${name}-`));
const exists = (p: string) => fs.access(p).then(() => true, () => false);
const write = async (file: string, content: unknown) => {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, typeof content === "string" ? content : JSON.stringify(content));
};

test("the shipped migrations are numbered 1, 2, 3 … without gaps", () => {
  assert.doesNotThrow(() => checkMigrations(MIGRATIONS));
  assert.throws(() => checkMigrations([{ version: 2, name: "x", run: async () => {} }]), /expected 1/);
});

test("runs only the migrations that have not run yet, in order", async () => {
  const home = await tempDir("order");
  const ran: number[] = [];
  const list: Migration[] = [1, 2, 3].map((v) => ({ version: v, name: "step " + v, run: async () => { ran.push(v); } }));
  await write(path.join(home, "version.json"), { format: 1, app: "1.0.0-alpha.2", migrations: [{ version: 1, name: "step 1", at: "2026-01-01" }] });
  await write(path.join(home, "kids/kim/profile.json"), { id: "kim" });

  const report = await migrate({ home, appVersion: "1.0.0-alpha.3", migrations: list, log: quiet });
  assert.deepEqual(ran, [2, 3]);
  assert.equal(report.from, 1);
  assert.equal(report.to, 3);
  const v = await readVersion(home);
  assert.equal(v.format, 3);
  assert.equal(v.app, "1.0.0-alpha.3");
  assert.deepEqual(v.migrations.map((m) => m.version), [1, 2, 3]);
  // a backup of the old folder was made before
  assert.ok(report.backup && (await exists(path.join(report.backup, "kids/kim/profile.json"))));
  assert.equal(JSON.parse(await fs.readFile(path.join(report.backup!, "version.json"), "utf8")).format, 1);

  // the second start has nothing to do
  ran.length = 0;
  const again = await migrate({ home, appVersion: "1.0.0-alpha.3", migrations: list, log: quiet });
  assert.deepEqual(ran, []);
  assert.equal(again.backup, null);
});

test("a failing migration stops the row, does not crash, and runs again at the next start", async () => {
  const home = await tempDir("fail");
  let broken = true;
  const list: Migration[] = [
    { version: 1, name: "ok", run: async () => {} },
    { version: 2, name: "broken", run: async () => { if (broken) throw new Error("boom"); } },
    { version: 3, name: "after", run: async () => {} },
  ];
  const first = await migrate({ home, appVersion: "1.0.0", migrations: list, log: quiet });
  assert.equal(first.to, 1);
  assert.deepEqual(first.failed, { version: 2, error: "boom" });
  assert.equal((await readVersion(home)).format, 1);

  broken = false;
  const second = await migrate({ home, appVersion: "1.0.0", migrations: list, log: quiet });
  assert.deepEqual(second.ran, ["broken", "after"]);
  assert.equal((await readVersion(home)).format, 3);
});

test("a broken version.json counts as format 0, a newer one is left alone", async () => {
  const home = await tempDir("broken");
  await write(path.join(home, "version.json"), "{ not json");
  assert.equal((await readVersion(home)).format, 0);

  await write(path.join(home, "version.json"), { format: 99, app: "9.0.0", migrations: [] });
  const report = await migrate({ home, appVersion: "1.0.0", migrations: MIGRATIONS, log: quiet });
  assert.equal(report.newer, true);
  assert.equal((await readVersion(home)).format, 99);
});

test("only the newest backups are kept", async () => {
  const home = await tempDir("keep");
  await write(path.join(home, "parents.json"), {});
  for (let v = 1; v <= 4; v++) {
    const list: Migration[] = Array.from({ length: v }, (_, i) => ({ version: i + 1, name: "m" + (i + 1), run: async () => {} }));
    await migrate({ home, appVersion: "1.0.0", migrations: list, keepBackups: 2, log: quiet });
    await new Promise((r) => setTimeout(r, 5)); // backups are named after the time
  }
  const backups = await fs.readdir(path.join(home, "backups"));
  assert.equal(backups.length, 2);
  assert.ok(backups.every((b) => !b.includes("backups")));
});

test("v1: the old folder ~/.ibis-studio moves to ~/.ibis-tutor", async () => {
  const root = await tempDir("v1");
  const legacyHome = path.join(root, ".ibis-studio");
  const home = path.join(root, ".ibis-tutor");
  await write(path.join(legacyHome, "parents.json"), { hash: "x" });
  await write(path.join(legacyHome, "kids/kim/profile.json"), { id: "kim" });

  const report = await migrate({ home, legacyHome, appVersion: "1.0.0-alpha.3", migrations: MIGRATIONS.slice(0, 1), log: quiet }); // the app as shipped with v1
  assert.equal(report.to, 1);
  assert.equal(report.failed, undefined);
  assert.ok(await exists(path.join(home, "kids/kim/profile.json")));
  assert.ok(await exists(path.join(home, "parents.json")));
  assert.equal(await exists(legacyHome), false);
  assert.equal((await readVersion(home)).format, 1);

  // safe to run twice
  await MIGRATIONS[0].run({ home, legacyHome, log: quiet });
  assert.ok(await exists(path.join(home, "kids/kim/profile.json")));
});

test("v1: a fresh start without old data, and both folders with data", async () => {
  const root = await tempDir("v1b");
  const home = path.join(root, ".ibis-tutor");
  const fresh = await migrate({ home, legacyHome: path.join(root, ".ibis-studio"), appVersion: "1.0.0", migrations: MIGRATIONS.slice(0, 1), log: quiet });
  assert.equal(fresh.to, 1);
  assert.equal(fresh.backup, null);

  // both have data: the new folder wins, the old one stays untouched
  const legacyHome = path.join(root, "old");
  await write(path.join(legacyHome, "parents.json"), { hash: "old" });
  await write(path.join(home, "parents.json"), { hash: "new" });
  await MIGRATIONS[0].run({ home, legacyHome, log: quiet });
  assert.equal(JSON.parse(await fs.readFile(path.join(home, "parents.json"), "utf8")).hash, "new");
  assert.ok(await exists(path.join(legacyHome, "parents.json")));
});

test("v2: folders with kids or a password are for kids, a new folder asks at the first start", async () => {
  const run = (home: string) => MIGRATIONS[1].run({ home, legacyHome: null, log: quiet });
  const settingsOf = async (home: string) => JSON.parse(await fs.readFile(path.join(home, "settings.json"), "utf8"));

  // an old folder with a kid (format v1)
  const withKid = await tempDir("v2a");
  await write(path.join(withKid, "version.json"), { format: 1, app: "1.0.0-alpha.3", migrations: [] });
  await write(path.join(withKid, "kids/kim/profile.json"), { id: "kim" });
  const report = await migrate({ home: withKid, appVersion: "1.0.0-alpha.4", migrations: MIGRATIONS.slice(0, 2), log: quiet });
  assert.equal(report.to, 2);
  assert.equal(report.failed, undefined);
  assert.equal((await settingsOf(withKid)).mode, "kids");

  // only a password, and a settings.json with other fields: they stay
  const withPassword = await tempDir("v2b");
  await write(path.join(withPassword, "parents.json"), { hash: "x" });
  await write(path.join(withPassword, "settings.json"), { model: "opus" });
  await run(withPassword);
  assert.deepEqual(await settingsOf(withPassword), { model: "opus", mode: "kids" });

  // a mode that is already there is never changed, also when it runs twice
  const adults = await tempDir("v2c");
  await write(path.join(adults, "kids/sam/profile.json"), { id: "sam" });
  await write(path.join(adults, "settings.json"), { mode: "adults" });
  await run(adults);
  await run(adults);
  assert.equal((await settingsOf(adults)).mode, "adults");

  // a broken settings.json does not crash; a new, empty folder gets no settings.json
  const broken = await tempDir("v2d");
  await write(path.join(broken, "parents.json"), { hash: "x" });
  await write(path.join(broken, "settings.json"), "{ not json");
  await run(broken);
  assert.equal((await settingsOf(broken)).mode, "kids");
  const fresh = await tempDir("v2e");
  await run(fresh);
  assert.equal(await exists(path.join(fresh, "settings.json")), false);
});

test("v3: a folder for adults names the profile used last, kids and new folders stay as they are", async () => {
  const run = (home: string) => MIGRATIONS[2].run({ home, legacyHome: null, log: quiet });
  const settingsOf = async (home: string) => JSON.parse(await fs.readFile(path.join(home, "settings.json"), "utf8"));

  // adults from alpha.4 with profiles (format v2): the one practised last keeps its data
  const adults = await tempDir("v3a");
  await write(path.join(adults, "version.json"), { format: 2, app: "1.0.0-alpha.4", migrations: [] });
  await write(path.join(adults, "settings.json"), { mode: "adults", model: "opus" });
  await write(path.join(adults, "kids/zoe-2/profile.json"), { id: "zoe-2", created: "2026-03-01", lastDay: "2026-11-30" });
  await write(path.join(adults, "kids/sam-1/profile.json"), { id: "sam-1", created: "2026-02-01", lastDay: "2026-10-01" });
  await write(path.join(adults, "kids/no-dates/profile.json"), { id: "no-dates" });
  await write(path.join(adults, "kids/broken/profile.json"), "{ not json");
  const report = await migrate({ home: adults, appVersion: "1.0.0-alpha.5", migrations: MIGRATIONS, log: quiet });
  assert.equal(report.to, 3);
  assert.equal(report.failed, undefined);
  assert.ok(report.backup);
  assert.deepEqual(await settingsOf(adults), { mode: "adults", model: "opus", adultProfile: "zoe-2" });

  // running twice changes nothing, also when a profile is added
  await write(path.join(adults, "kids/aaa/profile.json"), { id: "aaa", created: "2026-01-01", lastDay: "2026-12-01" });
  await run(adults);
  assert.equal((await settingsOf(adults)).adultProfile, "zoe-2");

  // nobody practised yet: the oldest, and a profile without dates is never first
  const unused = await tempDir("v3e");
  await write(path.join(unused, "settings.json"), { mode: "adults" });
  await write(path.join(unused, "kids/a/profile.json"), { id: "a" });
  await write(path.join(unused, "kids/b/profile.json"), { id: "b", created: "2026-05-01" });
  await write(path.join(unused, "kids/c/profile.json"), { id: "c", created: "2026-01-01" });
  await run(unused);
  assert.equal((await settingsOf(unused)).adultProfile, "c");

  // kids, adults without a profile, and a broken settings.json are left alone
  const kids = await tempDir("v3b");
  await write(path.join(kids, "settings.json"), { mode: "kids" });
  await write(path.join(kids, "kids/kim/profile.json"), { id: "kim" });
  await run(kids);
  assert.deepEqual(await settingsOf(kids), { mode: "kids" });
  const empty = await tempDir("v3c");
  await write(path.join(empty, "settings.json"), { mode: "adults" });
  await run(empty);
  assert.deepEqual(await settingsOf(empty), { mode: "adults" });
  const broken = await tempDir("v3d");
  await write(path.join(broken, "settings.json"), "{ not json");
  await run(broken);
  assert.equal(await fs.readFile(path.join(broken, "settings.json"), "utf8"), "{ not json");
});
