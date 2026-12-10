// main/index.ts – Where Ibis Tutor starts.
//
// An Electron app has two parts:
//  1. The main process (src/main): opens the window, reads and saves files, starts Claude Code.
//  2. The user interface (folder src/renderer): what you see and click. It is a React web page.
// The two talk by sending messages: every channel sends one request to the mediator (presentation/ipc), and
// src/preload is the other side. This file only plugs Electron into the composition root and opens the window.

import path from 'node:path';

import { app, ipcMain } from 'electron';

import { fixPath } from './infrastructure/claude/shellPath.ts';
import { ElectronShell } from './infrastructure/electron/ElectronShell.ts';
import { toolsEngine } from './infrastructure/setup/toolsEngine.ts';
import { updateEngine } from './infrastructure/updates/updateEngine.ts';
import { plugIn, registerChannels, startApp, stopApp, stopIbis } from './presentation/compositionRoot.ts';

// IBIS_CONFIG_DIR (tests, trying things out): the window's own storage goes there too, so a fresh folder is a real first start.
if (process.env.IBIS_CONFIG_DIR && path.isAbsolute(process.env.IBIS_CONFIG_DIR))
  app.setPath('userData', process.env.IBIS_CONFIG_DIR);
const ROOT = app.getAppPath(); // the project folder (where package.json is)
const ICON = path.join(ROOT, 'resources/icon.png'); // the app icon (made from resources/icon-source.png by scripts/make-icon.sh)

plugIn({ shell: new ElectronShell(ICON, stopIbis), toolsEngine: toolsEngine(), updateEngine: () => updateEngine() });
registerChannels((channel, listener) => ipcMain.handle(channel, listener));

void app.whenReady().then(async () => {
  if (app.isPackaged) fixPath(); // started from the Finder: find "claude" in ~/.local/bin and the like
  app.dock?.setIcon(ICON); // macOS: our icon in the Dock instead of the Electron atom
  // The About window shows our name and version (semver from package.json), not Electron's.
  // On macOS the icon there is the one from app.dock.setIcon; on Windows and Linux it comes from iconPath.
  app.setAboutPanelOptions({
    applicationName: 'Ibis Tutor',
    applicationVersion: app.getVersion(),
    version: '',
    iconPath: ICON,
  });
  if (process.env.IBIS_ABOUT) setTimeout(() => app.showAboutPanel(), 1500); // for checking the About window by hand
  await startApp(ROOT);
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => stopApp());
