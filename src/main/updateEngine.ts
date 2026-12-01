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
import { fakeEngine, type UpdateEngine } from "./updates.ts";

const { autoUpdater } = electronUpdater;

// Errors that only mean "there is nothing to update to", e.g. no finished version yet on the stable channel,
// or a release from before auto updates (no latest-mac.yml). They are not shown as a problem.
// Only the messages electron-updater's GitHub provider gives for these cases; anything else stays an error.
const NOTHING_THERE = /No published versions on GitHub|Unable to find latest version on GitHub|Cannot find latest[\w-]*\.yml in the latest release artifacts/i;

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
        const message = String((err as Error)?.message ?? err);
        if (NOTHING_THERE.test(message)) { console.warn("[updates] no update file on the release page:", message.split("\n")[0]); return null; }
        throw err;
      }
    },
    async download(onProgress) {
      const listener = (p: { percent: number }) => onProgress?.(p.percent);
      autoUpdater.on("download-progress", listener);
      try { await autoUpdater.downloadUpdate(); } finally { autoUpdater.off("download-progress", listener); }
    },
    install() { autoUpdater.quitAndInstall(false, true); }, // restart with the new version right away
  };
}

// The engine for this app, and whether it can update at all (a development build cannot, unless a test feed is set).
export function updateEngine(env: NodeJS.ProcessEnv = process.env): { engine: UpdateEngine; available: boolean } {
  const fake = fakeEngine(env.IBIS_UPDATE_FAKE);
  if (fake) return { engine: fake, available: true };
  const feedUrl = env.IBIS_UPDATE_URL || undefined;
  return { engine: realEngine(feedUrl), available: app.isPackaged || Boolean(feedUrl) };
}
