// Why: in development macOS shows the name and icon of node_modules/electron/dist/Electron.app ("Electron").
// It runs as postinstall, so a failure only warns and never breaks npm install.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const NAME = 'Ibis Tutor';
const root = path.join(import.meta.dirname, '..');
const bundle = path.join(root, 'node_modules/electron/dist/Electron.app');
const plist = path.join(bundle, 'Contents/Info.plist');

function run(): void {
  if (process.platform !== 'darwin') return;
  if (!fs.existsSync(plist)) return console.log('dev-app-name: Electron.app not found, nothing to do');
  const set = (key: string, value: string) => execFileSync('plutil', ['-replace', key, '-string', value, plist]);
  set('CFBundleName', NAME);
  set('CFBundleDisplayName', NAME);
  fs.copyFileSync(path.join(root, 'resources/icon.icns'), path.join(bundle, 'Contents/Resources/electron.icns'));
  // Why: changing the files breaks Electron's signature and macOS would refuse to start it; re-sign ad hoc.
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'ignore' });
  // Why: touching the bundle makes macOS read the name and icon again.
  execFileSync('touch', [bundle]);
  console.log(`dev-app-name: Electron.app in node_modules is now called "${NAME}"`);
}

try {
  run();
} catch (err) {
  console.warn('dev-app-name: skipped (' + (err instanceof Error ? err.message : String(err)) + ')');
}
