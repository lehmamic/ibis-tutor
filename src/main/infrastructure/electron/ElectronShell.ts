// ElectronShell.ts – The app's window and what only Electron can do: the window (and its self test), messages to
// it, the folder dialog, the colours, a restart, opening a file, printing HTML to a PDF.
import fs from 'node:fs/promises';
import path from 'node:path';

import { app, BrowserWindow, dialog, nativeTheme, shell } from 'electron';

import type { AppTheme } from '../../../shared/contracts/settings.ts';
import type { IAppLifecycle } from '../../application/abstractions/IAppLifecycle.ts';
import type { IFileOpener, IPdfPrinter } from '../../application/abstractions/IFiles.ts';
import type { IWindow, NewsArea } from '../../application/abstractions/IWindow.ts';

export class ElectronShell implements IWindow, IAppLifecycle, IFileOpener, IPdfPrinter {
  #win: BrowserWindow | null = null;
  readonly #icon: string;
  readonly #beforeRestart: () => void;

  constructor(icon: string, beforeRestart: () => void) {
    this.#icon = icon;
    this.#beforeRestart = beforeRestart;
  }

  openWindow(): void {
    const w = new BrowserWindow({
      width: 1280,
      height: 860,
      minWidth: 900,
      minHeight: 600,
      title: 'Ibis Tutor',
      icon: this.#icon, // Windows and Linux show it in the title bar and task bar
      backgroundColor: '#11141c',
      webPreferences: {
        preload: path.join(import.meta.dirname, '../preload/index.cjs'),
        contextIsolation: true, // user interface and engine room are kept apart
        nodeIntegration: false, // the user interface may not touch the computer directly
        sandbox: true,
      },
    });
    this.#win = w;
    // Open links to the internet in the normal browser, never inside the app.
    w.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://')) void shell.openExternal(url);
      return { action: 'deny' };
    });
    const devUrl = process.env.ELECTRON_RENDERER_URL; // set by electron-vite while developing
    w.webContents.on('will-navigate', (e, url) => {
      if (!url.startsWith('file://') && !(devUrl && url.startsWith(devUrl))) e.preventDefault();
    });

    // While developing, Vite serves the page (it updates instantly when you save). Otherwise we load the built files.
    if (devUrl) void w.loadURL(devUrl + '#' + (process.env.IBIS_VIEW || ''));
    else
      void w.loadFile(path.join(import.meta.dirname, '../renderer/index.html'), { hash: process.env.IBIS_VIEW || '' });
    if (process.env.IBIS_SMOKE) smokeTest(w, process.env.IBIS_SMOKE);
  }

  // A message to the window (the panel view, an update, a page to open …).
  send(channel: string, ...args: unknown[]): void {
    this.#win?.webContents.send(channel, ...args);
  }

  news(area: NewsArea): void {
    this.send('news', area);
  }

  version(): string {
    return app.getVersion();
  }

  // Light, dark or like the computer. Electron passes it to the page as prefers-color-scheme (see theme/tokens.css).
  applyTheme(theme: AppTheme): void {
    nativeTheme.themeSource = theme;
  }

  restart(afterMs: number): void {
    setTimeout(() => {
      this.#beforeRestart();
      app.relaunch();
      app.exit(0);
    }, afterMs);
  }

  async pickFolder(): Promise<string | null> {
    const options = {
      title: 'Neuer Datenordner',
      buttonLabel: 'Wählen',
      properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[],
    };
    const r = this.#win ? await dialog.showOpenDialog(this.#win, options) : await dialog.showOpenDialog(options);
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
  }

  open(file: string): void {
    if (!process.env.IBIS_SMOKE) void shell.openPath(file);
  }

  // Worksheets: print HTML in an invisible window to a PDF (no scripts run in it).
  async print(html: string): Promise<Buffer> {
    const printer = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
    try {
      await printer.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(String(html)));
      return await printer.webContents.printToPDF({
        pageSize: 'A4',
        printBackground: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      });
    } finally {
      printer.destroy();
    }
  }
}

// Self test: IBIS_SMOKE=picture.png npm start → takes a screenshot and quits (IBIS_SMOKE_SIZE=1920x1080 for another window size).
function smokeTest(w: BrowserWindow, picture: string): void {
  if (process.env.IBIS_THEME === 'light' || process.env.IBIS_THEME === 'dark')
    nativeTheme.themeSource = process.env.IBIS_THEME; // IBIS_THEME=light|dark
  const size = /^(\d+)x(\d+)$/.exec(process.env.IBIS_SMOKE_SIZE || ''); // e.g. IBIS_SMOKE_SIZE=1920x1080
  if (size) w.setSize(Number(size[1]), Number(size[2]));
  const errors: string[] = [];
  w.webContents.on('console-message', (e) => {
    if (e.level === 'error') errors.push(e.message);
  });
  const capture = async () => {
    const script = process.env.IBIS_SMOKE_JS;
    if (script) await w.webContents.executeJavaScript(script).catch((e: unknown) => errors.push(String(e)));
    await new Promise((r) => setTimeout(r, 900));
    const image = await w.webContents.capturePage();
    await fs.writeFile(picture, image.toPNG());
    await fs.writeFile(picture + '.log', errors.join('\n'));
    app.quit();
  };
  w.webContents.once('did-finish-load', () => setTimeout(() => void capture(), 1500));
}
