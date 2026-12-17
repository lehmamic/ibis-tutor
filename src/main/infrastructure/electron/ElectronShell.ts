import fs from 'node:fs/promises';
import path from 'node:path';

import {
  app,
  BrowserWindow,
  type BrowserWindowConstructorOptions,
  clipboard,
  ClipboardItem,
  dialog,
  nativeTheme,
  Notification,
  shell,
} from 'electron';

import type { AppTheme } from '../../../shared/contracts/settings.ts';
import type { IAppLifecycle } from '../../application/abstractions/IAppLifecycle.ts';
import type { IFeedbackDesk } from '../../application/abstractions/IFeedback.ts';
import type { IFileOpener, IPdfPrinter, PrintOptions } from '../../application/abstractions/IFiles.ts';
import type { IJobNotices, JobEndNote } from '../../application/abstractions/IJobNotices.ts';
import type { ILogViewer } from '../../application/abstractions/ILogViewer.ts';
import type { IWebPageOpener } from '../../application/abstractions/IWebPageOpener.ts';
import type { IWindow, NewsArea } from '../../application/abstractions/IWindow.ts';
import { ISSUE_PAGE } from '../../domain/feedback/issueUrl.ts';
import { startupTimeline } from '../system/StartupTimeline.ts';
import { openHttpsLink } from './externalLinks.ts';
import { fitToOnePage } from './fitToOnePage.ts';

// Why: the same colour as --paper and index.html, so nothing flashes before the first paint.
const DARK_PAPER = '#0c1020';
const LIGHT_PAPER = '#f4f5fa';

const LOG_VIEWER_VIEW = 'log-viewer';

const DONE_TITLE: Record<JobEndNote['kind'], string> = {
  material: 'Material ist fertig gelesen',
  exercises: 'Neue Übungen sind fertig',
  'worksheet-check': 'Blatt ist geprüft',
  'source-search': 'Die Suche nach Quellen ist fertig',
  source: 'Eine Quelle wartet auf die Eltern',
  representation: 'Darstellung ist überarbeitet',
  lesson: 'Eine neue Lektion ist geschrieben',
  reference: 'Ein Spickzettel ist geschrieben',
};
const FAILED_TITLE = 'Ein Auftrag hat nicht geklappt';
const OPEN_HINT = 'Klick hier, um es in Ibis Tutor anzusehen.';

type WindowSize = Pick<
  BrowserWindowConstructorOptions,
  'width' | 'height' | 'minWidth' | 'minHeight' | 'title' | 'icon'
>;

// Why one place: every window gets the preload bridge (window.ibis), so each must have exactly these guards.
function guardedWindow(size: WindowSize): BrowserWindow {
  const smokeRun = Boolean(process.env.IBIS_SMOKE);
  const w = new BrowserWindow({
    ...size,
    show: !smokeRun,
    backgroundColor: nativeTheme.shouldUseDarkColors ? DARK_PAPER : LIGHT_PAPER,
    webPreferences: {
      preload: path.join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Why offscreen: the self-test window stays hidden so it never takes the focus, and a hidden window paints nothing for capturePage.
      offscreen: smokeRun,
    },
  });
  // Why: a foreign page inside the app would get the preload bridge (window.ibis), so links open in the browser.
  w.webContents.setWindowOpenHandler(({ url }) => {
    void openHttpsLink(url);
    return { action: 'deny' };
  });
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  w.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://') && !(devUrl && url.startsWith(devUrl))) e.preventDefault();
  });
  return w;
}

function loadRenderer(w: BrowserWindow, view: string): void {
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  if (devUrl) void w.loadURL(devUrl + '#' + view);
  else void w.loadFile(path.join(import.meta.dirname, '../renderer/index.html'), { hash: view });
}

export class ElectronShell
  implements IWindow, IJobNotices, IAppLifecycle, IFileOpener, IPdfPrinter, IFeedbackDesk, ILogViewer, IWebPageOpener
{
  #win: BrowserWindow | null = null;
  // Why kept: a notification that is garbage collected no longer reports its click.
  readonly #notices = new Set<Notification>();
  #logViewer: BrowserWindow | null = null;
  readonly #icon: string;
  readonly #beforeRestart: () => void;

  constructor(icon: string, beforeRestart: () => void) {
    this.#icon = icon;
    this.#beforeRestart = beforeRestart;
  }

  openWindow(): void {
    const w = guardedWindow({
      width: 1280,
      height: 860,
      minWidth: 900,
      minHeight: 600,
      title: 'Ibis Tutor',
      icon: this.#icon,
    });
    this.#win = w;
    w.once('ready-to-show', () => startupTimeline.mark('window.rendered'));
    w.on('closed', () => this.#logViewer?.close());
    loadRenderer(w, process.env.IBIS_VIEW || '');
    if (process.env.IBIS_SMOKE) smokeTest(w, process.env.IBIS_SMOKE);
  }

  showLogViewer(): void {
    const open = this.#logViewer;
    if (open && !open.isDestroyed()) {
      if (open.isMinimized()) open.restore();
      open.focus();
      return;
    }
    const w = guardedWindow({
      width: 1180,
      height: 780,
      minWidth: 720,
      minHeight: 480,
      title: 'Protokoll',
      icon: this.#icon,
    });
    this.#logViewer = w;
    w.on('closed', () => {
      if (this.#logViewer === w) this.#logViewer = null;
    });
    loadRenderer(w, LOG_VIEWER_VIEW);
  }

  send(channel: string, ...args: unknown[]): void {
    this.#win?.webContents.send(channel, ...args);
  }

  news(area: NewsArea): void {
    this.send('news', area);
  }

  // Why no title: a system notification can show on a locked screen, so no kid name and no content.
  jobEnded(note: JobEndNote): void {
    this.send('job-ended', note);
    const w = this.#win;
    if (!w || w.isDestroyed() || w.isFocused() || process.env.IBIS_SMOKE || !Notification.isSupported()) return;
    const notice = new Notification({
      title: note.outcome === 'done' ? DONE_TITLE[note.kind] : FAILED_TITLE,
      body: OPEN_HINT,
    });
    const forget = () => this.#notices.delete(notice);
    notice.on('click', () => {
      forget();
      if (w.isDestroyed()) return;
      if (w.isMinimized()) w.restore();
      w.show();
      w.focus();
      this.send('job-open', note);
    });
    notice.on('close', forget);
    this.#notices.add(notice);
    notice.show();
  }

  version(): string {
    return app.getVersion();
  }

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

  async saveFileAs(defaultName: string): Promise<string | null> {
    const options = {
      title: 'Log sichern',
      buttonLabel: 'Sichern',
      defaultPath: path.join(app.getPath('desktop'), defaultName),
    };
    const r = this.#win ? await dialog.showSaveDialog(this.#win, options) : await dialog.showSaveDialog(options);
    return r.canceled || !r.filePath ? null : r.filePath;
  }

  open(file: string): void {
    if (!process.env.IBIS_SMOKE) void shell.openPath(file);
  }

  async captureWindow(): Promise<Buffer | null> {
    if (!this.#win || this.#win.isDestroyed()) return null;
    const image = await this.#win.webContents.capturePage();
    return image.isEmpty() ? null : image.toPNG();
  }

  osVersion(): string {
    return process.getSystemVersion();
  }

  async copyImage(png: Buffer): Promise<void> {
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(png)], { type: 'image/png' }) })]);
  }

  async copyText(text: string): Promise<void> {
    await clipboard.writeText(text);
  }

  // Why only this page: the URL is built from text the user typed, so nothing else may open from here.
  async openIssue(url: string): Promise<void> {
    if (!url.startsWith(ISSUE_PAGE + '?')) throw new Error('Not a GitHub issue URL of Ibis Tutor');
    if (!process.env.IBIS_SMOKE) await openHttpsLink(url);
  }

  async openWebPage(url: string): Promise<void> {
    if (!process.env.IBIS_SMOKE) await openHttpsLink(url);
  }

  showFolder(folder: string): void {
    if (!process.env.IBIS_SMOKE) void shell.openPath(folder);
  }

  // Why: no scripts in the print window: the worksheet HTML carries texts written by Claude.
  async print(html: string, options: PrintOptions = {}): Promise<Buffer> {
    const printer = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
    try {
      await printer.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(String(html)));
      const pdf = (scale: number, onlyFirstPage = false) =>
        printer.webContents.printToPDF({
          pageSize: 'A4',
          printBackground: true,
          margins: { top: 0, bottom: 0, left: 0, right: 0 },
          scale,
          ...(onlyFirstPage ? { pageRanges: '1' } : {}),
        });
      return options.onePage ? await fitToOnePage(pdf) : await pdf(1);
    } finally {
      printer.destroy();
    }
  }
}

function smokeTest(w: BrowserWindow, picture: string): void {
  if (process.env.IBIS_THEME === 'light' || process.env.IBIS_THEME === 'dark')
    nativeTheme.themeSource = process.env.IBIS_THEME;
  const size = /^(\d+)x(\d+)$/.exec(process.env.IBIS_SMOKE_SIZE || '');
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
  const loaded = new Promise<void>((resolve) =>
    w.webContents.once('did-finish-load', () => setTimeout(resolve, SMOKE_SETTLE_MS)),
  );
  const dataLoaded = Promise.race([
    startupTimeline.reached('renderer.dataLoaded'),
    new Promise((resolve) => setTimeout(resolve, SMOKE_MAX_WAIT_MS)),
  ]);
  void Promise.all([loaded, dataLoaded]).then(async () => {
    await writeStartupTimes(picture);
    await capture();
  });
}

const SMOKE_SETTLE_MS = 1500;
const SMOKE_MAX_WAIT_MS = 10_000;
const SUMMARY_MARKS = ['window.rendered', 'renderer.firstPaint', 'renderer.dataLoaded'];

async function writeStartupTimes(picture: string): Promise<void> {
  const marks = startupTimeline.marks();
  await fs.writeFile(picture + '.startup.json', JSON.stringify(marks, null, 2));
  const at = (event: string) => marks.find((m) => m.event === event)?.msSinceStart ?? '-';
  process.stdout.write(`ibis startup: ${SUMMARY_MARKS.map((event) => `${event}=${at(event)}ms`).join(' ')}\n`);
}
