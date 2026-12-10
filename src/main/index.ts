import path from 'node:path';

import { app, ipcMain } from 'electron';

import { fixPath } from './infrastructure/claude/shellPath.ts';
import { ElectronShell } from './infrastructure/electron/ElectronShell.ts';
import { toolsEngine } from './infrastructure/setup/toolsEngine.ts';
import { updateEngine } from './infrastructure/updates/updateEngine.ts';
import { plugIn, registerChannels, startApp, stopApp, stopIbis } from './presentation/compositionRoot.ts';

// Why: the window's own storage moves too, so a fresh IBIS_CONFIG_DIR is a real first start.
if (process.env.IBIS_CONFIG_DIR && path.isAbsolute(process.env.IBIS_CONFIG_DIR))
  app.setPath('userData', process.env.IBIS_CONFIG_DIR);
const ROOT = app.getAppPath();
const ICON = path.join(ROOT, 'resources/icon.png');

plugIn({ shell: new ElectronShell(ICON, stopIbis), toolsEngine: toolsEngine(), updateEngine: () => updateEngine() });
registerChannels((channel, listener) => ipcMain.handle(channel, listener));

void app.whenReady().then(async () => {
  // Why: an app started from the Finder lacks the terminal PATH and would not find "claude" in ~/.local/bin.
  if (app.isPackaged) fixPath();
  app.dock?.setIcon(ICON);
  // Why: macOS takes the About icon from app.dock.setIcon; only Windows and Linux use iconPath.
  app.setAboutPanelOptions({
    applicationName: 'Ibis Tutor',
    applicationVersion: app.getVersion(),
    version: '',
    iconPath: ICON,
  });
  if (process.env.IBIS_ABOUT) setTimeout(() => app.showAboutPanel(), 1500);
  await startApp(ROOT);
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => stopApp());
