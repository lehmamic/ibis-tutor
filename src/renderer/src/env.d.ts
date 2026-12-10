import type { IbisApi } from '../../shared/contracts/api.ts';

declare global {
  // Why: no import; the build injects it from package.json (electron.vite.config.ts).
  const __APP_VERSION__: string;
  interface Window {
    ibis: IbisApi;
  }
}
