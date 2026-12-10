import { readFileSync } from 'node:fs';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import { viteYak } from 'next-yak/vite';
import type { Plugin } from 'vite';

const VERSION: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:";
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  // Why only when building: Vite needs more freedoms while developing.
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
};

export default defineConfig({
  main: {},
  preload: {
    // Why CommonJS: Electron needs it for preload scripts.
    build: { rolldownOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } } },
  },
  renderer: {
    define: { __APP_VERSION__: JSON.stringify(VERSION) },
    plugins: [viteYak({ basePath: import.meta.dirname }), react(), contentSecurityPolicy],
  },
});
