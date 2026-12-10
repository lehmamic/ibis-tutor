// electron.vite.config.ts – One tool (electron-vite) builds all three parts of the app:
//   main     = engine room (src/main)
//   preload  = the bridge (src/preload), built as CommonJS because Electron needs that for preload scripts
//   renderer = the React user interface (src/renderer), styled with next-yak
import { readFileSync } from 'node:fs';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import { viteYak } from 'next-yak/vite';
import type { Plugin } from 'vite';

// The app version (semver) lives in package.json. The user interface shows it in the parents' area.
const VERSION: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

// Security rules for the finished app: only load our own code. Pictures may also be data: URLs.
// (While developing, Vite needs a few more freedoms, so we only add this when building.)
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:";
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
};

export default defineConfig({
  main: {},
  preload: {
    build: { rolldownOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } } },
  },
  renderer: {
    define: { __APP_VERSION__: JSON.stringify(VERSION) },
    plugins: [viteYak({ basePath: import.meta.dirname }), react(), contentSecurityPolicy],
  },
});
