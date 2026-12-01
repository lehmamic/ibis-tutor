// updateEngine.ts – Downloads and installs updates with electron-updater (the rules are in updates.ts).
//
// Where the updates come from: the releases of github.com/lehmamic/ibis-tutor (see "publish" in electron-builder.yml).
// Each release has latest-mac.yml (which version, which file) and a .zip of the app next to the .dmg.
// macOS installs only updates that are signed with the same certificate as the running app.
//
// Environment variables:
//   IBIS_UPDATE_URL=<url>    take the updates from this folder instead of GitHub (it needs latest-mac.yml),
//                            e.g. a local test server. Works while developing too.
//   IBIS_UPDATE_FAKE=<value> no download at all, a pretend release page (see fakeEngine in updates.ts).

import { app } from "electron";
import electronUpdater from "electron-updater";
import { fakeEngine, nothingThere, type UpdateEngine } from "./updates.ts";

const { autoUpdater } = electronUpdater;

function realEngine(feedUrl: string | undefined): UpdateEngine {
  autoUpdater.autoDownload = false;        // updates.ts decides when to download
  autoUpdater.autoInstallOnAppQuit = true; // a downloaded update is installed when the app closes
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = console;
  if (feedUrl) {
    autoUpdater.setFeedURL({ provider: "generic", url: feedUrl });
    autoUpdater.forceDevUpdateConfig = true; // allowed while developing too
  }
  return {
    configure({ prerelease }) { autoUpdater.allowPrerelease = prerelease; },
    async check() {
      try {
        const result = await autoUpdater.checkForUpdates();
        return result?.isUpdateAvailable ? result.updateInfo.version : null;
      } catch (err) {
        // e.g. no finished version yet, or a release from before auto updates: not a problem (see nothingThere)
        if (nothingThere(err)) { console.warn("[updates] nothing to update to:", String((err as Error)?.message ?? err).split("\n")[0]); return null; }
        throw err;
      }
    },
    async download(onProgress) {
      autoUpdater.autoInstallOnAppQuit = true;
      const listener = (p: { percent: number }) => onProgress?.(p.percent);
      autoUpdater.on("download-progress", listener);
      try { await autoUpdater.downloadUpdate(); } finally { autoUpdater.off("download-progress", listener); }
    },
    install() { autoUpdater.quitAndInstall(false, true); }, // restart with the new version right away
    discard() { autoUpdater.autoInstallOnAppQuit = false; }, // the downloaded file stays in the cache, but is not installed
  };
}

// The engine for this app, and whether it can update at all (a development build cannot, unless a test feed is set).
export function updateEngine(env: NodeJS.ProcessEnv = process.env): { engine: UpdateEngine; available: boolean } {
  const fake = fakeEngine(env.IBIS_UPDATE_FAKE);
  if (fake) return { engine: fake, available: true };
  const feedUrl = env.IBIS_UPDATE_URL || undefined;
  return { engine: realEngine(feedUrl), available: app.isPackaged || Boolean(feedUrl) };
}
