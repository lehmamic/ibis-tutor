// updates.test.ts – The app updates itself from the GitHub releases (src/main/updates.ts).
// The engine (electron-updater) is replaced by a small fake one, so no network and no Electron are needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-updates-"));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const updates = await import("../src/main/updates.ts");
const settings = await import("../src/main/settings.ts");
type Engine = import("../src/main/updates.ts").UpdateEngine;

// A fake engine: «latest» is what the release page has for each channel.
function fakeEngine(latest: { stable?: string; prerelease?: string } = {}) {
  const calls: string[] = [];
  let prerelease = false;
  let fail = "";
  const engine: Engine & { calls: string[]; fail: (m: string) => void; latest: typeof latest } = {
    calls,
    latest,
    fail: (m) => { fail = m; },
    configure(o) { prerelease = o.prerelease; calls.push(`configure ${o.prerelease ? "prerelease" : "stable"}`); },
    async check() {
      calls.push("check");
      if (fail) throw new Error(fail);
      return (prerelease ? latest.prerelease ?? latest.stable : latest.stable) ?? null;
    },
    async download(onProgress) { calls.push("download"); onProgress?.(50); },
    install() { calls.push("install"); },
  };
  return engine;
}

// A clock and a timer we move by hand.
function fakeTimer() {
  let job: { fn: () => void; ms: number } | null = null;
  return {
    schedule: (fn: () => void, ms: number) => { job = { fn, ms }; return () => { job = null; }; },
    get ms() { return job?.ms ?? null; },
    fire: () => job?.fn(),
  };
}

async function setUp(file: unknown = {}) {
  await fs.writeFile(path.join(home, "settings.json"), JSON.stringify(file));
  await settings.loadSettings();
}

function make(engine: Engine, o: { version?: string; env?: NodeJS.ProcessEnv; timer?: ReturnType<typeof fakeTimer>; packaged?: boolean } = {}) {
  const timer = o.timer ?? fakeTimer();
  const seen: unknown[] = [];
  const u = updates.createUpdater({
    engine, appVersion: o.version ?? "1.0.0", env: o.env ?? {}, schedule: timer.schedule,
    now: () => new Date("2026-12-01T10:00:00Z"), onChange: (v) => seen.push(v), available: o.packaged ?? true,
  });
  return { u, timer, seen };
}

test("updates: the channel is prerelease when the app was first opened with a prerelease version, otherwise stable", async () => {
  assert.equal(updates.defaultChannel("1.0.0-alpha.4"), "prerelease");
  assert.equal(updates.defaultChannel("1.2.0"), "stable");

  await setUp({ mode: "kids" });
  const { u } = make(fakeEngine(), { version: "1.0.0-alpha.5" });
  await u.start();
  assert.equal(u.view().channel, "prerelease");
  assert.equal(u.view().auto, true, "auto updates are on by default");
  // the choice is remembered, so a later stable version keeps the channel
  const file = JSON.parse(await fs.readFile(path.join(home, "settings.json"), "utf8"));
  assert.deepEqual(file.updates, { auto: true, channel: "prerelease" });
  assert.equal(file.mode, "kids", "other settings stay");
  u.stop();

  await settings.loadSettings();
  const later = make(fakeEngine(), { version: "1.0.0" });
  await later.u.start();
  assert.equal(later.u.view().channel, "prerelease");
  later.u.stop();
});

test("updates: a fresh stable install uses the stable channel", async () => {
  await setUp({});
  const { u } = make(fakeEngine(), { version: "1.1.0" });
  await u.start();
  assert.equal(u.view().channel, "stable");
  u.stop();
});

test("updates: broken update settings fall back to the defaults, never a crash", async () => {
  assert.deepEqual(settings.cleanSettings({ updates: { auto: "yes", channel: "beta", lastCheck: 5 } }), { updates: {} });
  assert.deepEqual(settings.cleanSettings({ updates: "on" }), {});
  assert.deepEqual(settings.cleanSettings({ updates: { auto: false, channel: "stable", lastCheck: "2026-12-01T10:00:00.000Z" } }),
    { updates: { auto: false, channel: "stable", lastCheck: "2026-12-01T10:00:00.000Z" } });
  await setUp({ updates: { auto: "yes", channel: "beta" } });
  const { u } = make(fakeEngine(), { version: "1.0.0" });
  await u.start();
  assert.equal(u.view().auto, true);
  assert.equal(u.view().channel, "stable");
  u.stop();
});

test("updates: with auto updates on, the app checks regularly, downloads a newer version and offers to install it", async () => {
  await setUp({ updates: { auto: true, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.1.0" });
  const { u, timer, seen } = make(engine, { version: "1.0.0" });
  await u.start();
  assert.equal(timer.ms, updates.FIRST_CHECK_MS, "the first check comes soon after the start");
  await timer.fire();
  await u.idle();
  assert.deepEqual(u.view().status, { state: "ready", version: "1.1.0" });
  assert.deepEqual(engine.calls, ["configure stable", "check", "download"]);
  assert.equal(u.view().lastCheck, "2026-12-01T10:00:00.000Z");
  assert.equal(timer.ms, updates.CHECK_EVERY_MS, "then again every few hours");
  assert.ok(seen.length >= 2, "the window hears about every change");
  const saved = JSON.parse(await fs.readFile(path.join(home, "settings.json"), "utf8"));
  assert.equal(saved.updates.lastCheck, "2026-12-01T10:00:00.000Z", "the last check is remembered");

  await u.install();
  assert.equal(engine.calls.at(-1), "install");
  u.stop();
});

test("updates: nothing newer means no update, and errors are shown without a crash", async () => {
  await setUp({ updates: { auto: true, channel: "stable" } });
  const engine = fakeEngine({});
  const { u } = make(engine);
  await u.start();
  assert.deepEqual((await u.checkNow()).status, { state: "none" });
  engine.fail("net::ERR_INTERNET_DISCONNECTED");
  const view = await u.checkNow();
  assert.equal(view.status.state, "error");
  assert.match((view.status as { message: string }).message, /nicht geklappt/);
  await assert.rejects(u.install(), /Kein Update/);
  u.stop();
});

test("updates: with auto updates off, the app does not check by itself, but a check by hand finds and installs updates", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.1.0" });
  const { u, timer } = make(engine, { version: "1.0.0" });
  await u.start();
  assert.equal(timer.ms, null, "no timer");
  assert.deepEqual((await u.checkNow()).status, { state: "available", version: "1.1.0" });
  assert.ok(!engine.calls.includes("download"), "no download without asking");
  await u.install(); // downloads first, then installs
  assert.deepEqual(engine.calls.slice(-2), ["download", "install"]);
  u.stop();
});

test("updates: switching auto updates and the channel is saved and checks again", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.0.0", prerelease: "1.1.0-beta.1" });
  const { u, timer } = make(engine, { version: "1.0.0" });
  await u.start();
  await u.setAuto(true);
  assert.equal(timer.ms, updates.FIRST_CHECK_MS);
  await u.setAuto(false);
  assert.equal(timer.ms, null);
  const view = await u.setChannel("prerelease");
  assert.equal(view.channel, "prerelease");
  assert.deepEqual(view.status, { state: "available", version: "1.1.0-beta.1" });
  assert.ok(engine.calls.includes("configure prerelease"));
  const saved = JSON.parse(await fs.readFile(path.join(home, "settings.json"), "utf8"));
  assert.deepEqual({ auto: saved.updates.auto, channel: saved.updates.channel }, { auto: false, channel: "prerelease" });
  await assert.rejects(u.setChannel("beta" as never), /Unbekannter Kanal/);
  u.stop();
});

test("updates: environment variables override the settings (for tests and trying things out)", async () => {
  await setUp({ updates: { auto: true, channel: "stable" } });
  const env = { IBIS_AUTO_UPDATE: "off", IBIS_UPDATE_CHANNEL: "prerelease", IBIS_UPDATE_INTERVAL: "5" };
  const { u, timer } = make(fakeEngine(), { env });
  await u.start();
  const view = u.view();
  assert.equal(view.auto, false);
  assert.equal(view.channel, "prerelease");
  assert.equal(view.autoFixed, true);
  assert.equal(view.channelFixed, true);
  assert.equal(timer.ms, null);
  await assert.rejects(u.setAuto(true), /IBIS_AUTO_UPDATE/);
  await assert.rejects(u.setChannel("stable"), /IBIS_UPDATE_CHANNEL/);
  u.stop();

  const on = make(fakeEngine(), { env: { IBIS_AUTO_UPDATE: "on", IBIS_UPDATE_INTERVAL: "5" } });
  await on.u.start();
  await on.timer.fire();
  await on.u.idle();
  assert.equal(on.timer.ms, 5 * 60_000, "IBIS_UPDATE_INTERVAL is in minutes");
  on.u.stop();
});

test("updates: an app that cannot update (e.g. while developing) says so and never checks", async () => {
  await setUp({});
  const engine = fakeEngine({ stable: "9.0.0" });
  const { u, timer } = make(engine, { packaged: false });
  await u.start();
  assert.equal(u.view().available, false);
  assert.equal(timer.ms, null);
  assert.equal((await u.checkNow()).status.state, "idle");
  assert.ok(!engine.calls.includes("check"));
  u.stop();
});

test("updates: versions are compared like semver", () => {
  assert.equal(updates.isNewer("1.1.0", "1.0.0"), true);
  assert.equal(updates.isNewer("1.0.0", "1.0.0-alpha.4"), true, "the finished version beats its test versions");
  assert.equal(updates.isNewer("1.0.0-alpha.10", "1.0.0-alpha.9"), true, "numbers are compared as numbers");
  assert.equal(updates.isNewer("1.0.0-beta.1", "1.0.0-alpha.9"), true);
  assert.equal(updates.isNewer("v1.0.1", "1.0.0"), true, "a v in front is fine");
  assert.equal(updates.isNewer("1.0.0-alpha.4", "1.0.0"), false);
  assert.equal(updates.isNewer("1.0.0", "1.0.0"), false);
  assert.equal(updates.isNewer("0.9.9", "1.0.0"), false);
  assert.equal(updates.isNewer("1.2.3+build.5", "1.2.1"), true, "build metadata is ignored");
  assert.equal(updates.isNewer("1.2.1+b", "1.2.1"), false);
});

test("updates: IBIS_UPDATE_FAKE gives a pretend release page (for screenshots and trying the window out)", async () => {
  assert.equal(updates.fakeEngine(undefined), null, "not set: the real engine");
  const found = updates.fakeEngine("1.2.0")!;
  assert.equal(await found.check(), "1.2.0");
  let percent = 0;
  await found.download((p) => { percent = p; });
  assert.equal(percent, 100);
  assert.equal(await updates.fakeEngine("none")!.check(), null);
  await assert.rejects(updates.fakeEngine("error")!.check());
});

test("updates: a failed download shows an error, and the app looks again later", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.1.0" });
  let failDownload = true;
  const download = engine.download.bind(engine);
  engine.download = async (p) => { if (failDownload) throw new Error("net::ERR_CONNECTION_RESET"); return download(p); };
  const { u } = make(engine, { version: "1.0.0" });
  await u.start();
  await u.checkNow();
  await assert.rejects(u.install(), /nicht geklappt/);
  assert.equal(u.view().status.state, "error", "not stuck in «downloading»");
  failDownload = false;
  assert.deepEqual((await u.checkNow()).status, { state: "available", version: "1.1.0" }, "the next check runs");
  u.stop();
});

test("updates: the app is only told to get ready (stop Ibis) right before the engine installs", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.1.0" });
  const order: string[] = [];
  const install = engine.install.bind(engine);
  engine.install = () => { order.push("install"); install(); };
  const timer = fakeTimer();
  const u = updates.createUpdater({ engine, appVersion: "1.0.0", env: {}, schedule: timer.schedule, available: true, beforeInstall: () => { order.push("before"); } });
  await u.start();
  await assert.rejects(u.install(), /Kein Update/);
  assert.deepEqual(order, [], "nothing stopped when there is nothing to install");
  await u.checkNow();
  await u.install();
  assert.deepEqual(order, ["before", "install"]);
  u.stop();
});

test("updates: the app waits for beforeInstall, and hears when the install fails", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.1.0" });
  const order: string[] = [];
  engine.install = () => { order.push("install"); throw new Error("kaputt"); };
  const timer = fakeTimer();
  const u = updates.createUpdater({
    engine, appVersion: "1.0.0", env: {}, schedule: timer.schedule, available: true,
    beforeInstall: async () => { await new Promise((r) => setTimeout(r, 5)); order.push("before"); },
    installFailed: () => { order.push("failed"); },
  });
  await u.start();
  await u.checkNow();
  await assert.rejects(u.install(), /kaputt/);
  assert.deepEqual(order, ["before", "install", "failed"]);
  u.stop();
});

test("updates: two clicks install once, and a job that starts during beforeInstall stops the install", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.1.0" });
  const order: string[] = [];
  engine.install = () => { order.push("install"); };
  let busy: string | null = null;
  let jobStarts = false; // a job of Claude starts while beforeInstall waits
  const timer = fakeTimer();
  const u = updates.createUpdater({
    engine, appVersion: "1.0.0", env: {}, schedule: timer.schedule, available: true,
    canInstall: () => busy,
    beforeInstall: async () => { order.push("before"); await new Promise((r) => setTimeout(r, 5)); if (jobStarts) busy = "Claude arbeitet gerade"; },
    installFailed: () => { order.push("failed"); },
  });
  await u.start();
  await u.checkNow();
  await Promise.all([u.install(), u.install()]);
  assert.deepEqual(order, ["before", "install"]);
  order.length = 0;
  jobStarts = true;
  await assert.rejects(u.install(), /Claude arbeitet/);
  assert.deepEqual(order, ["before", "failed"]);
  u.stop();
});

test("updates: a huge IBIS_UPDATE_INTERVAL is capped, so the timer never fires right away", async () => {
  await setUp({ updates: { auto: true, channel: "stable" } });
  const { u, timer } = make(fakeEngine(), { env: { IBIS_UPDATE_INTERVAL: "100000" } });
  await u.start();
  await timer.fire();
  await u.idle();
  assert.equal(timer.ms, updates.MAX_TIMER_MS);
  u.stop();
});

test("updates: switching the channel during a check waits for it and then looks on the new channel", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.0.0", prerelease: "1.1.0-beta.1" });
  let release!: () => void;
  const check = engine.check.bind(engine);
  let slow = true;
  engine.check = async () => { if (slow) { slow = false; await new Promise<void>((r) => { release = r; }); } return check(); };
  const { u } = make(engine, { version: "1.0.0" });
  await u.start();
  const first = u.checkNow(); // still running on «stable»
  await new Promise((r) => setTimeout(r, 0));
  const switched = u.setChannel("prerelease");
  release();
  await first;
  assert.deepEqual((await switched).status, { state: "available", version: "1.1.0-beta.1" });
  u.stop();
});

test("updates: no saving while saving is not allowed (e.g. the data folder is moving)", async () => {
  await setUp({ updates: { auto: true, channel: "stable" } });
  let allowed = false;
  const timer = fakeTimer();
  const u = updates.createUpdater({ engine: fakeEngine({}), appVersion: "1.0.0", env: {}, schedule: timer.schedule, available: true, canSave: () => allowed, now: () => new Date("2026-12-01T10:00:00Z") });
  await u.start();
  await u.checkNow();
  const file = JSON.parse(await fs.readFile(path.join(home, "settings.json"), "utf8"));
  assert.equal(file.updates.lastCheck, undefined, "nothing written");
  assert.equal(u.view().lastCheck, "2026-12-01T10:00:00.000Z", "still shown");
  allowed = true;
  u.stop();
});

test("updates: only a real «not there» counts as no update; network and server errors stay errors", () => {
  const err = (code: string, message: string) => Object.assign(new Error(message), { code });
  assert.equal(updates.nothingThere(err("ERR_UPDATER_CHANNEL_FILE_NOT_FOUND", "Cannot find latest-mac.yml in the latest release artifacts: HttpError: 404")), true);
  assert.equal(updates.nothingThere(err("ERR_UPDATER_NO_PUBLISHED_VERSIONS", "No published versions on GitHub")), true);
  assert.equal(updates.nothingThere(err("ERR_UPDATER_LATEST_VERSION_NOT_FOUND", "Unable to find latest version on GitHub (…): HttpError: 404 \"Not Found\"")), true, "no finished version yet");
  assert.equal(updates.nothingThere(err("ERR_UPDATER_LATEST_VERSION_NOT_FOUND", "Unable to find latest version on GitHub (…): HttpError: 403 rate limit")), false);
  assert.equal(updates.nothingThere(err("ERR_UPDATER_LATEST_VERSION_NOT_FOUND", "Unable to find latest version on GitHub (…): Error: net::ERR_CONNECTION_RESET")), false);
  assert.equal(updates.nothingThere(err("ERR_UPDATER_INVALID_RELEASE_FEED", "Cannot parse releases feed: Error: Unable to find latest version on GitHub")), false);
  assert.equal(updates.nothingThere(new Error("Cannot find latest-mac.yml in the latest release artifacts")), false, "no code: an error");
});

test("updates: switching to «stable» keeps a downloaded test version ready (macOS installs it anyway when the app quits)", async () => {
  await setUp({ updates: { auto: true, channel: "prerelease" } });
  const engine = fakeEngine({ prerelease: "1.2.0-beta.1" });
  const { u } = make(engine, { version: "1.1.0" });
  await u.start();
  assert.deepEqual((await u.checkNow()).status, { state: "ready", version: "1.2.0-beta.1" });
  const view = await u.setChannel("stable");
  assert.equal(view.channel, "stable");
  assert.deepEqual(view.status, { state: "ready", version: "1.2.0-beta.1" }, "shown as it is, not hidden");
  u.stop();
});

test("updates: installing stops when the app is busy right before the restart (e.g. Claude started a job during the download)", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.1.0" });
  let busy = "";
  let stopped = 0;
  const timer = fakeTimer();
  const u = updates.createUpdater({ engine, appVersion: "1.0.0", env: {}, schedule: timer.schedule, available: true,
    canInstall: () => busy || null, beforeInstall: () => { stopped++; } });
  await u.start();
  await u.checkNow();
  const download = engine.download.bind(engine);
  engine.download = async (p) => { busy = "Claude arbeitet gerade."; return download(p); }; // a job starts while downloading
  await assert.rejects(u.install(), /Claude arbeitet gerade/);
  assert.equal(stopped, 0, "Ibis keeps running");
  assert.ok(!engine.calls.includes("install"));
  assert.equal(u.view().status.state, "ready", "the download is kept for later");
  busy = "";
  await u.install();
  assert.equal(engine.calls.at(-1), "install");
  u.stop();
});

test("updates: «Installieren» during a check waits for the check instead of failing", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({ stable: "1.1.0" });
  const { u } = make(engine, { version: "1.0.0" });
  await u.start();
  await u.checkNow();
  const again = u.checkNow(); // status is «checking» now
  await u.install();
  await again;
  assert.equal(engine.calls.at(-1), "install");
  u.stop();
});

test("updates: when saving fails, the old setting stays (view and engine agree)", async () => {
  await setUp({ updates: { auto: false, channel: "stable" } });
  const engine = fakeEngine({});
  const { u, timer } = make(engine, { version: "1.0.0" });
  await u.start();
  const file = path.join(home, "settings.json");
  await fs.rm(file);
  await fs.mkdir(file); // a folder where the file should be: writing fails
  try {
    await assert.rejects(u.setChannel("prerelease"));
    await assert.rejects(u.setAuto(true));
  } finally { await fs.rm(file, { recursive: true }); }
  assert.equal(u.view().channel, "stable");
  assert.equal(u.view().auto, false);
  assert.equal(timer.ms, null);
  assert.ok(!engine.calls.includes("configure prerelease"));
  u.stop();
});

test("updates: an engine that does not restart (IBIS_UPDATE_FAKE) never stops Ibis", async () => {
  await setUp({ updates: { auto: true, channel: "stable" } });
  let stopped = 0;
  const timer = fakeTimer();
  const u = updates.createUpdater({ engine: updates.fakeEngine("9.9.0")!, appVersion: "1.0.0", env: {}, schedule: timer.schedule, available: true, beforeInstall: () => { stopped++; } });
  await u.start();
  await u.checkNow();
  await u.install();
  assert.equal(stopped, 0);
  u.stop();
});

test("updates: IBIS_UPDATE_INTERVAL is at least one minute", async () => {
  await setUp({ updates: { auto: true, channel: "stable" } });
  const { u, timer } = make(fakeEngine(), { env: { IBIS_UPDATE_INTERVAL: "0.001" } });
  await u.start();
  await timer.fire();
  await u.idle();
  assert.equal(timer.ms, 60_000);
  u.stop();
});
