// updates.ts – The app updates itself from the releases on GitHub.
//
// How it works:
//  - With auto updates on (the default), the app looks for a newer version soon after the start and then every
//    few hours. A newer version is downloaded in the background. The window then shows «Update bereit», and one
//    click restarts the app with the new version. (Closing the app installs it too.)
//  - With auto updates off, the app only looks when the parents press «Nach Updates suchen».
//  - Channel «stable» takes only finished versions, «prerelease» also test versions (1.2.0-beta.1).
//    The first start decides the default: a test version starts on «prerelease», a finished one on «stable».
//
// The settings are in settings.json ({ "updates": { "auto": true, "channel": "stable", "lastCheck": "…" } }).
// The real downloading and installing is done by the engine (updateEngine.ts, with electron-updater).
// This file has the rules only, so the tests can use a fake engine.
//
// Environment variables (tests, trying things out) win over the settings:
//   IBIS_AUTO_UPDATE=on|off        auto updates on or off
//   IBIS_UPDATE_CHANNEL=stable|prerelease
//   IBIS_UPDATE_INTERVAL=<minutes> how often to look (default: every 4 hours)
//   IBIS_UPDATE_URL, IBIS_UPDATE_FAKE: see updateEngine.ts

import * as settings from "./settings.ts";
import type { UpdateChannel, UpdateSettings, UpdateStatus, UpdateView } from "../shared/types.ts";

export const FIRST_CHECK_MS = 10_000;          // the first look, soon after the start
export const CHECK_EVERY_MS = 4 * 60 * 60_000; // then every 4 hours
export const MAX_TIMER_MS = 2 ** 31 - 1;       // setTimeout cannot wait longer (about 24 days); more would fire at once

// What the engine must do. check() gives the newest version on the release page (or null when there is none).
export interface UpdateEngine {
  configure(o: { prerelease: boolean }): void;
  check(): Promise<string | null>;
  download(onProgress?: (percent: number) => void): Promise<void>;
  install(): void; // quits the app and starts the new version
  restarts?: boolean; // false: install() does not really quit (the fake engine), so the app must not get ready for it
}

// Errors of electron-updater that only mean "there is nothing to update to": no release yet, no finished version yet
// on the stable channel (/releases/latest answers 404), or a release without latest-mac.yml (from before auto updates).
// Decided on the error code; network, rate limit and server errors stay errors.
export function nothingThere(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null;
  const code = e?.code;
  if (code === "ERR_UPDATER_CHANNEL_FILE_NOT_FOUND" || code === "ERR_UPDATER_NO_PUBLISHED_VERSIONS") return true;
  return code === "ERR_UPDATER_LATEST_VERSION_NOT_FOUND" && /HttpError: 404\b/.test(String(e?.message ?? ""));
}

export type UpdaterOptions = {
  engine: UpdateEngine;
  appVersion: string;
  available: boolean;              // false: this app cannot update itself (e.g. while developing)
  env?: NodeJS.ProcessEnv;
  onChange?: (view: UpdateView) => void;
  schedule?: (fn: () => void, ms: number) => () => void; // returns a function that cancels
  now?: () => Date;
  canSave?: () => boolean;           // false: do not write settings.json now (e.g. while the data folder moves)
  canInstall?: () => string | null;  // right before the restart: a reason not to restart now (e.g. Claude is busy), or null
  beforeInstall?: () => void | Promise<void>; // right before the engine quits the app (e.g. stop Ibis, after its last note)
  installFailed?: (why: "busy" | "error") => void; // busy: the app got busy during beforeInstall; error: the engine failed
};

// A version like 1.0.0-alpha.4 is a test version (prerelease).
export const defaultChannel = (version: string): UpdateChannel => (version.includes("-") ? "prerelease" : "stable");

// Is version a newer than b? (semver: 1.2.0 > 1.2.0-beta.2 > 1.2.0-beta.1 > 1.1.0)
// Build metadata (+build.5) does not count, as in semver.
export function isNewer(a: string, b: string): boolean {
  const split = (v: string) => { const [core, pre] = v.replace(/^v/, "").replace(/\+.*$/s, "").split(/-(.*)/s); return { core: core.split(".").map(Number), pre: pre ? pre.split(".") : [] }; };
  const x = split(a), y = split(b);
  for (let i = 0; i < 3; i++) if ((x.core[i] || 0) !== (y.core[i] || 0)) return (x.core[i] || 0) > (y.core[i] || 0);
  if (!x.pre.length || !y.pre.length) return !x.pre.length && y.pre.length > 0; // a finished version beats its test versions
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i], q = y.pre[i];
    if (p === undefined) return false;
    if (q === undefined) return true;
    if (p === q) continue;
    const pn = /^\d+$/.test(p), qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) > Number(q);
    if (pn !== qn) return !pn; // words come after numbers
    return p > q;
  }
  return false;
}

function envSwitch(value: string | undefined): boolean | undefined {
  if (!value) return undefined;
  if (/^(on|1|true|yes)$/i.test(value)) return true;
  if (/^(off|0|false|no)$/i.test(value)) return false;
  return undefined;
}

const defaultSchedule = (fn: () => void, ms: number) => {
  const t = setTimeout(fn, ms);
  t.unref?.(); // a waiting check never keeps the app alive
  return () => clearTimeout(t);
};

export function createUpdater(o: UpdaterOptions) {
  const env = o.env ?? process.env;
  const schedule = o.schedule ?? defaultSchedule;
  const now = o.now ?? (() => new Date());
  const envAuto = envSwitch(env.IBIS_AUTO_UPDATE);
  const envChannel = env.IBIS_UPDATE_CHANNEL === "stable" || env.IBIS_UPDATE_CHANNEL === "prerelease" ? env.IBIS_UPDATE_CHANNEL : undefined;
  const minutes = Number(env.IBIS_UPDATE_INTERVAL);
  const every = Number.isFinite(minutes) && minutes > 0 ? Math.min(Math.max(minutes, 1) * 60_000, MAX_TIMER_MS) : CHECK_EVERY_MS;

  let saved: Required<Pick<UpdateSettings, "auto" | "channel">> & { lastCheck?: string } = { auto: true, channel: defaultChannel(o.appVersion) };
  let status: UpdateStatus = { state: "idle" };
  let cancel: (() => void) | null = null;
  let work: Promise<unknown> = Promise.resolve();
  let running: Promise<UpdateView> | null = null;

  const auto = () => envAuto ?? saved.auto;
  const channel = () => envChannel ?? saved.channel;
  const view = (): UpdateView => ({
    version: o.appVersion, available: o.available,
    auto: auto(), autoFixed: envAuto !== undefined,
    channel: channel(), channelFixed: envChannel !== undefined,
    lastCheck: saved.lastCheck ?? null, status,
  });
  const set = (next: UpdateStatus) => { status = next; o.onChange?.(view()); };
  const save = async () => { if (o.canSave?.() ?? true) await settings.saveSettings({ updates: { ...saved } }); };
  // Change a setting only when it could be saved: otherwise the window would show a setting the app does not use.
  async function change(next: Partial<typeof saved>): Promise<void> {
    const before = saved;
    saved = { ...saved, ...next };
    try { await save(); } catch (err) { saved = before; throw err; }
  }

  function plan(first: boolean): void {
    cancel?.();
    cancel = null;
    if (!o.available || !auto()) return;
    cancel = schedule(() => {
      plan(false); // the next look is planned before this one runs, so an error never stops the checks
      work = check().catch(() => {});
    }, first ? FIRST_CHECK_MS : every);
  }

  const DOWNLOAD_FAILED = "Das Update hat nicht geklappt. Bitte später nochmals versuchen."; // the reason is in the log
  let downloading: Promise<void> | null = null;
  // One download at a time (a double click waits for the running one). A failed download becomes an error,
  // so the next check runs again (a status stuck at «downloading» would block all checks).
  function download(version: string): Promise<void> {
    downloading ??= (async () => {
      set({ state: "downloading", version, percent: 0 });
      try {
        await o.engine.download((percent) => set({ state: "downloading", version, percent: Math.round(percent) }));
        set({ state: "ready", version });
      } catch (err) {
        console.error("[updates]", err);
        set({ state: "error", message: DOWNLOAD_FAILED });
        throw new Error(DOWNLOAD_FAILED);
      }
    })().finally(() => { downloading = null; });
    return downloading;
  }

  function check(): Promise<UpdateView> {
    if (!o.available) return Promise.resolve(view());
    if (running) return running;
    // A downloaded update stays ready: looking again must not throw it away.
    if (status.state === "ready" || status.state === "downloading") return Promise.resolve(view());
    running = (async () => {
      set({ state: "checking" });
      try {
        const latest = await o.engine.check();
        saved.lastCheck = now().toISOString();
        await save().catch(() => {});
        if (!latest || !isNewer(latest, o.appVersion)) set({ state: "none" });
        else if (auto()) await download(latest).catch(() => {}); // the error is in the status already
        else set({ state: "available", version: latest });
      } catch (err) {
        console.error("[updates]", err);
        set({ state: "error", message: "Die Suche nach Updates hat nicht geklappt. Ist der Computer mit dem Internet verbunden?" });
      }
      return view();
    })().finally(() => { running = null; });
    work = running;
    return running;
  }

  let installing: Promise<void> | null = null;
  async function installNow(): Promise<void> {
    await running?.catch(() => {}); // a check is running (e.g. «Nach Updates suchen»): wait for its result
    if (status.state === "downloading") await downloading;
    else if (status.state === "available") await download(status.version);
    if (status.state !== "ready") throw new Error("Kein Update zum Installieren da.");
    const reason = o.canInstall?.(); // asked again now: the download may have taken minutes
    if (reason) throw new Error(reason);
    if (o.engine.restarts !== false) {
      await o.beforeInstall?.();
      const late = o.canInstall?.(); // a job of Claude may have started while Ibis wrote its note
      if (late) { o.installFailed?.("busy"); throw new Error(late); }
    }
    try { o.engine.install(); } catch (err) { o.installFailed?.("error"); throw err; }
  }

  return {
    view,
    async start(): Promise<void> {
      const stored = settings.getSettings().updates ?? {};
      saved = { auto: stored.auto ?? true, channel: stored.channel ?? defaultChannel(o.appVersion), ...(stored.lastCheck ? { lastCheck: stored.lastCheck } : {}) };
      // Remember the defaults of the first start, so the channel stays when a finished version follows.
      if (stored.auto === undefined || stored.channel === undefined) await save().catch(() => {});
      if (o.available) o.engine.configure({ prerelease: channel() === "prerelease" });
      plan(true);
    },
    stop(): void { cancel?.(); cancel = null; },
    // For tests: waits until the running check (or download) is done.
    async idle(): Promise<void> { await work; },
    checkNow: check,
    async setAuto(on: boolean): Promise<UpdateView> {
      if (envAuto !== undefined) throw new Error("Automatische Updates sind mit IBIS_AUTO_UPDATE fest eingestellt.");
      await change({ auto: Boolean(on) });
      plan(true);
      o.onChange?.(view());
      return view();
    },
    async setChannel(next: UpdateChannel): Promise<UpdateView> {
      if (next !== "stable" && next !== "prerelease") throw new Error("Unbekannter Kanal.");
      if (envChannel !== undefined) throw new Error("Der Kanal ist mit IBIS_UPDATE_CHANNEL fest eingestellt.");
      await change({ channel: next });
      if (!o.available) return view();
      await running?.catch(() => {}); // a check on the old channel finishes first, its result does not count
      await downloading?.catch(() => {});
      o.engine.configure({ prerelease: next === "prerelease" });
      // A downloaded update stays «ready», also a test version after switching to «stable»: on macOS it is already
      // handed to the system and installed when the app quits, so hiding it would not be true (check() keeps it).
      if (status.state !== "ready" && status.state !== "downloading") status = { state: "idle" }; // found on the other channel: look again
      return check();
    },
    // Restart with the new version (installNow). Two clicks at once get the same install.
    install(): Promise<void> {
      installing ??= installNow().finally(() => { installing = null; });
      return installing;
    },
  };
}

export type Updater = ReturnType<typeof createUpdater>;

// IBIS_UPDATE_FAKE: a pretend release page, for screenshots and trying the window out without GitHub.
//   <version> (e.g. 9.9.0) a newer version is there · none: nothing newer · error: the check fails.
// Installing only writes a line; the app keeps running.
export function fakeEngine(value: string | undefined): UpdateEngine | null {
  if (!value) return null;
  return {
    restarts: false,
    configure() {},
    async check() {
      if (value === "error") throw new Error("IBIS_UPDATE_FAKE=error");
      return value === "none" ? null : value;
    },
    async download(onProgress) { onProgress?.(100); },
    install() { console.log("[updates] IBIS_UPDATE_FAKE: the app would restart with version " + value); },
  };
}
