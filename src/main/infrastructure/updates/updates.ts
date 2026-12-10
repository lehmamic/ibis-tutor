import type { UpdateChannel } from '../../../shared/contracts/settings.ts';
import type { UpdateStatus, UpdateView } from '../../../shared/views/settings.ts';
import type { UpdateSettings } from '../../application/abstractions/ISettings.ts';
import { KidError } from '../../domain/KidError.ts';
import * as settings from '../settings/settings.ts';
import { appLogger } from '../system/SwitchableLogger.ts';

export const FIRST_CHECK_MS = 10_000;
export const CHECK_EVERY_MS = 4 * 60 * 60_000;
// Why: setTimeout cannot wait longer (about 24 days); more would fire at once.
export const MAX_TIMER_MS = 2 ** 31 - 1;

export interface UpdateEngine {
  configure(o: { prerelease: boolean }): void;
  check(): Promise<string | null>;
  download(onProgress?: (percent: number) => void): Promise<void>;
  install(): void;
  // Why: false means install() does not really quit (the fake engine), so the app must not get ready for it.
  restarts?: boolean;
}

// Why these codes: electron-updater reports "nothing to update to" as errors (no release, /releases/latest answers 404
// on stable, a release without latest-mac.yml). Network, rate limit and server errors must stay errors.
export function nothingThere(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null;
  const code = e?.code;
  if (code === 'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND' || code === 'ERR_UPDATER_NO_PUBLISHED_VERSIONS') return true;
  return code === 'ERR_UPDATER_LATEST_VERSION_NOT_FOUND' && /HttpError: 404\b/.test(String(e?.message ?? ''));
}

export type UpdaterOptions = {
  engine: UpdateEngine;
  appVersion: string;
  available: boolean;
  env?: NodeJS.ProcessEnv;
  onChange?: (view: UpdateView) => void;
  schedule?: (fn: () => void, ms: number) => () => void;
  now?: () => Date;
  canSave?: () => boolean;
  canInstall?: () => string | null;
  beforeInstall?: () => void;
};

export const defaultChannel = (version: string): UpdateChannel => (version.includes('-') ? 'prerelease' : 'stable');

export function isNewer(a: string, b: string): boolean {
  const split = (v: string) => {
    const [core, pre] = v.replace(/^v/, '').replace(/\+.*$/s, '').split(/-(.*)/s);
    return { core: core.split('.').map(Number), pre: pre ? pre.split('.') : [] };
  };
  const x = split(a),
    y = split(b);
  for (let i = 0; i < 3; i++) if ((x.core[i] || 0) !== (y.core[i] || 0)) return (x.core[i] || 0) > (y.core[i] || 0);
  if (!x.pre.length || !y.pre.length) return !x.pre.length && y.pre.length > 0;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i],
      q = y.pre[i];
    if (p === undefined) return false;
    if (q === undefined) return true;
    if (p === q) continue;
    const pn = /^\d+$/.test(p),
      qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) > Number(q);
    if (pn !== qn) return !pn;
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
  // Why: a waiting check must never keep the app alive.
  t.unref?.();
  return () => clearTimeout(t);
};

export function createUpdater(o: UpdaterOptions) {
  const env = o.env ?? process.env;
  const schedule = o.schedule ?? defaultSchedule;
  const now = o.now ?? (() => new Date());
  const envAuto = envSwitch(env.IBIS_AUTO_UPDATE);
  const envChannel =
    env.IBIS_UPDATE_CHANNEL === 'stable' || env.IBIS_UPDATE_CHANNEL === 'prerelease'
      ? env.IBIS_UPDATE_CHANNEL
      : undefined;
  const minutes = Number(env.IBIS_UPDATE_INTERVAL);
  const every =
    Number.isFinite(minutes) && minutes > 0 ? Math.min(Math.max(minutes, 1) * 60_000, MAX_TIMER_MS) : CHECK_EVERY_MS;

  let saved: Required<Pick<UpdateSettings, 'auto' | 'channel'>> & { lastCheck?: string } = {
    auto: true,
    channel: defaultChannel(o.appVersion),
  };
  let status: UpdateStatus = { state: 'idle' };
  let cancel: (() => void) | null = null;
  let work: Promise<unknown> = Promise.resolve();
  let running: Promise<UpdateView> | null = null;

  const auto = () => envAuto ?? saved.auto;
  const channel = () => envChannel ?? saved.channel;
  const view = (): UpdateView => ({
    version: o.appVersion,
    available: o.available,
    auto: auto(),
    autoFixed: envAuto !== undefined,
    channel: channel(),
    channelFixed: envChannel !== undefined,
    lastCheck: saved.lastCheck ?? null,
    status,
  });
  const set = (next: UpdateStatus) => {
    status = next;
    o.onChange?.(view());
  };
  const save = async () => {
    if (o.canSave?.() ?? true) await settings.saveSettings({ updates: { ...saved } });
  };
  // Why roll back when saving fails: otherwise the window would show a setting the app does not use.
  async function change(next: Partial<typeof saved>): Promise<void> {
    const before = saved;
    saved = { ...saved, ...next };
    try {
      await save();
    } catch (err) {
      saved = before;
      throw err;
    }
  }

  function plan(first: boolean): void {
    cancel?.();
    cancel = null;
    if (!o.available || !auto()) return;
    cancel = schedule(
      () => {
        // Why first: an error in this check must never stop the next ones.
        plan(false);
        // Why silent: check() logs its errors and shows them in the status itself.
        work = check().catch(() => {});
      },
      first ? FIRST_CHECK_MS : every,
    );
  }

  const DOWNLOAD_FAILED = 'Das Update hat nicht geklappt. Bitte später nochmals versuchen.';
  let downloading: Promise<void> | null = null;
  // Why a failed download becomes an error: a status stuck at «downloading» would block all checks.
  function download(version: string): Promise<void> {
    downloading ??= (async () => {
      set({ state: 'downloading', version, percent: 0 });
      try {
        await o.engine.download((percent) => set({ state: 'downloading', version, percent: Math.round(percent) }));
        set({ state: 'ready', version });
      } catch (err) {
        appLogger.error('updates', 'update.download.failed', { version }, err);
        set({ state: 'error', message: DOWNLOAD_FAILED });
        throw new KidError(DOWNLOAD_FAILED);
      }
    })().finally(() => {
      downloading = null;
    });
    return downloading;
  }

  function check(): Promise<UpdateView> {
    if (!o.available) return Promise.resolve(view());
    if (running) return running;
    // Why: a downloaded update stays ready; looking again must not throw it away.
    if (status.state === 'ready' || status.state === 'downloading') return Promise.resolve(view());
    running = (async () => {
      set({ state: 'checking' });
      try {
        const latest = await o.engine.check();
        saved.lastCheck = now().toISOString();
        await save().catch((e) => appLogger.warn('updates', 'lastCheck.notSaved', {}, e));
        if (!latest || !isNewer(latest, o.appVersion)) set({ state: 'none' });
        // Why silent: download() already logged the error and put it into the status.
        else if (auto()) await download(latest).catch(() => {});
        else set({ state: 'available', version: latest });
      } catch (err) {
        appLogger.error('updates', 'update.check.failed', {}, err);
        set({
          state: 'error',
          message: 'Die Suche nach Updates hat nicht geklappt. Ist der Computer mit dem Internet verbunden?',
        });
      }
      return view();
    })().finally(() => {
      running = null;
    });
    work = running;
    return running;
  }

  return {
    view,
    async start(): Promise<void> {
      const stored = settings.getSettings().updates ?? {};
      saved = {
        auto: stored.auto ?? true,
        channel: stored.channel ?? defaultChannel(o.appVersion),
        ...(stored.lastCheck ? { lastCheck: stored.lastCheck } : {}),
      };
      // Why save the defaults: the channel of the first start must stay when a finished version follows.
      if (stored.auto === undefined || stored.channel === undefined)
        await save().catch((e) => appLogger.warn('updates', 'defaults.notSaved', {}, e));
      if (o.available) o.engine.configure({ prerelease: channel() === 'prerelease' });
      plan(true);
    },
    stop(): void {
      cancel?.();
      cancel = null;
    },
    async idle(): Promise<void> {
      await work;
    },
    checkNow: check,
    async setAuto(on: boolean): Promise<UpdateView> {
      if (envAuto !== undefined) throw new KidError('Automatische Updates sind mit IBIS_AUTO_UPDATE fest eingestellt.');
      await change({ auto: Boolean(on) });
      plan(true);
      o.onChange?.(view());
      return view();
    },
    async setChannel(next: UpdateChannel): Promise<UpdateView> {
      if (next !== 'stable' && next !== 'prerelease') throw new KidError('Unbekannter Kanal.');
      if (envChannel !== undefined) throw new KidError('Der Kanal ist mit IBIS_UPDATE_CHANNEL fest eingestellt.');
      await change({ channel: next });
      if (!o.available) return view();
      // Why wait: a check on the old channel finishes first, and its result does not count. Its errors are logged
      // and shown by check() and download() themselves.
      await running?.catch(() => {});
      await downloading?.catch(() => {});
      o.engine.configure({ prerelease: next === 'prerelease' });
      // Why a ready update stays (also after switching to «stable»): macOS already installs it when the app quits.
      if (status.state !== 'ready' && status.state !== 'downloading') status = { state: 'idle' };
      return check();
    },
    async install(): Promise<void> {
      // Why wait: a running check (e.g. «Nach Updates suchen») may still change the status; it logs its own errors.
      await running?.catch(() => {});
      if (status.state === 'downloading') await downloading;
      else if (status.state === 'available') await download(status.version);
      if (status.state !== 'ready') throw new KidError('Kein Update zum Installieren da.');
      // Why ask only now: the download may have taken minutes.
      const reason = o.canInstall?.();
      if (reason) throw new KidError(reason);
      if (o.engine.restarts !== false) o.beforeInstall?.();
      o.engine.install();
    },
  };
}

export type Updater = ReturnType<typeof createUpdater>;

export function fakeEngine(value: string | undefined): UpdateEngine | null {
  if (!value) return null;
  return {
    restarts: false,
    configure() {},
    async check() {
      if (value === 'error') throw new Error('IBIS_UPDATE_FAKE=error');
      return value === 'none' ? null : value;
    },
    async download(onProgress) {
      onProgress?.(100);
    },
    install() {
      appLogger.info('updates', 'update.fake.install', { version: value });
    },
  };
}
