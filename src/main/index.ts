import os from 'node:os';
import path from 'node:path';

import { app, ipcMain } from 'electron';

import { installAppMenu } from './infrastructure/electron/appMenu.ts';
import { ElectronShell } from './infrastructure/electron/ElectronShell.ts';
import { FigureImages } from './infrastructure/electron/FigureImages.ts';
import { PictureScaler } from './infrastructure/electron/PictureScaler.ts';
import { FileLogFiles } from './infrastructure/logging/FileLogFiles.ts';
import { loadLogKey } from './infrastructure/logging/logKey.ts';
import { LogRedactor } from './infrastructure/logging/LogRedactor.ts';
import { configDir } from './infrastructure/persistence/location.ts';
import { HOME } from './infrastructure/persistence/storage.ts';
import { toolsEngine } from './infrastructure/setup/toolsEngine.ts';
import { ElectronLogLogger } from './infrastructure/system/ElectronLogLogger.ts';
import { fixPath } from './infrastructure/system/shellPath.ts';
import { startupTimeline } from './infrastructure/system/StartupTimeline.ts';
import { updateEngine } from './infrastructure/updates/updateEngine.ts';
import { plugIn, registerChannels, startApp, stopApp, stopIbis } from './presentation/compositionRoot.ts';

// Why: the window's own storage moves too, so a fresh IBIS_CONFIG_DIR is a real first start.
if (process.env.IBIS_CONFIG_DIR && path.isAbsolute(process.env.IBIS_CONFIG_DIR))
  app.setPath('userData', process.env.IBIS_CONFIG_DIR);
const ROOT = app.getAppPath();
const ICON = path.join(ROOT, 'resources/icon.png');
// Why not in the data folder: it may lie in iCloud, and the log must also work when that folder is missing.
const LOG_FOLDER =
  process.env.IBIS_LOG_DIR && path.isAbsolute(process.env.IBIS_LOG_DIR)
    ? process.env.IBIS_LOG_DIR
    : app.getPath('logs');

const redactor = new LogRedactor({ home: os.homedir(), data: HOME }, loadLogKey(configDir()));
const logger = new ElectronLogLogger({ folder: LOG_FOLDER, debug: Boolean(process.env.IBIS_DEBUG), redactor });
logger.catchCrashes();
logger.info('startup', 'app.started', {
  version: app.getVersion(),
  platform: process.platform,
  arch: process.arch,
  electron: process.versions.electron,
  packaged: app.isPackaged,
  msSinceStart: Math.round(performance.now()),
});

const shell = new ElectronShell(ICON, stopIbis);
plugIn({
  shell,
  images: new FigureImages(),
  pictures: new PictureScaler(),
  toolsEngine: toolsEngine(),
  updateEngine: () => updateEngine(),
  log: { logger, files: new FileLogFiles(LOG_FOLDER), rememberKids: (ids) => redactor.rememberKids(ids) },
});
registerChannels((channel, listener) => ipcMain.handle(channel, listener));

void app.whenReady().then(async () => {
  startupTimeline.mark('whenReady');
  // Why: an app started from the Finder lacks the terminal PATH and would not find "claude" in ~/.local/bin.
  const pathReady = app.isPackaged ? readPath() : Promise.resolve();
  if (process.env.IBIS_SMOKE) app.dock?.hide();
  else app.dock?.setIcon(ICON);
  installAppMenu((action) => shell.send('menu', action));
  // Why: macOS takes the About icon from app.dock.setIcon; only Windows and Linux use iconPath.
  app.setAboutPanelOptions({
    applicationName: 'Ibis Tutor',
    applicationVersion: app.getVersion(),
    version: '',
    iconPath: ICON,
  });
  if (process.env.IBIS_ABOUT) setTimeout(() => app.showAboutPanel(), 1500);
  await startApp(ROOT, pathReady);
});
async function readPath(): Promise<void> {
  const started = performance.now();
  const { fromShell } = await fixPath();
  startupTimeline.mark('path.ready', { durationMs: Math.round(performance.now() - started), fromShell });
}

app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => stopApp());
