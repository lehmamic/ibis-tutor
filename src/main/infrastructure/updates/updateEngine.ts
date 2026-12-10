import { app } from 'electron';
import electronUpdater from 'electron-updater';

import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { appLogger } from '../system/SwitchableLogger.ts';
import { fakeEngine, nothingThere, type UpdateEngine } from './updates.ts';

const { autoUpdater } = electronUpdater;

const updaterLogger = (logger: ILogger) => {
  const message = (args: unknown[]) => ({ message: args.map(String).join(' ').split('\n')[0] });
  return {
    debug: (...args: unknown[]) => logger.debug('updates', 'updater.message', message(args)),
    info: (...args: unknown[]) => logger.info('updates', 'updater.message', message(args)),
    warn: (...args: unknown[]) => logger.warn('updates', 'updater.message', message(args)),
    error: (...args: unknown[]) => logger.error('updates', 'updater.message', message(args)),
  };
};

function realEngine(feedUrl: string | undefined): UpdateEngine {
  // Why: updates.ts decides when to download.
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = updaterLogger(appLogger);
  if (feedUrl) {
    autoUpdater.setFeedURL({ provider: 'generic', url: feedUrl });
    autoUpdater.forceDevUpdateConfig = true;
  }
  return {
    configure({ prerelease }) {
      autoUpdater.allowPrerelease = prerelease;
    },
    async check() {
      try {
        const result = await autoUpdater.checkForUpdates();
        return result?.isUpdateAvailable ? result.updateInfo.version : null;
      } catch (err) {
        // Why null: no finished version yet, or a release from before auto updates, is no problem (see nothingThere).
        if (nothingThere(err)) {
          appLogger.info('updates', 'update.nothingThere');
          return null;
        }
        throw err;
      }
    },
    async download(onProgress) {
      const listener = (p: { percent: number }) => onProgress?.(p.percent);
      autoUpdater.on('download-progress', listener);
      try {
        await autoUpdater.downloadUpdate();
      } finally {
        autoUpdater.off('download-progress', listener);
      }
    },
    install() {
      autoUpdater.quitAndInstall(false, true);
    },
  };
}

export function updateEngine(env: NodeJS.ProcessEnv = process.env): { engine: UpdateEngine; available: boolean } {
  const fake = fakeEngine(env.IBIS_UPDATE_FAKE);
  if (fake) return { engine: fake, available: true };
  const feedUrl = env.IBIS_UPDATE_URL || undefined;
  return { engine: realEngine(feedUrl), available: app.isPackaged || Boolean(feedUrl) };
}
