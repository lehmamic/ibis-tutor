// env.d.ts – Tells TypeScript that window.ibis exists (it comes from src/preload).
import type { IbisApi } from '../../shared/contracts/api.ts';

declare global {
  const __APP_VERSION__: string; // from package.json, see electron.vite.config.ts
  interface Window {
    ibis: IbisApi;
  }
}
