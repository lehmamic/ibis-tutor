// dev-app-name.ts – While developing, the app runs inside node_modules/electron/dist/Electron.app.
// macOS takes the name in the menu bar and the icon in Cmd-Tab from that program, so it says "Electron".
// This script renames that copy to "Ibis Tutor" and gives it our icon. It runs after every npm install
// (postinstall) and only changes files in node_modules, never the real app.
//
// Only on macOS. It never makes npm install fail: if something goes wrong, it just says so.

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
  // Changing the files breaks Electron's signature, and macOS would refuse to start it. So we sign it again (ad hoc, only for this computer).
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'ignore' });
  execFileSync('touch', [bundle]); // tells macOS to read the name and icon again
  console.log(`dev-app-name: Electron.app in node_modules is now called "${NAME}"`);
}

try {
  run();
} catch (err) {
  console.warn('dev-app-name: skipped (' + (err instanceof Error ? err.message : String(err)) + ')');
}
