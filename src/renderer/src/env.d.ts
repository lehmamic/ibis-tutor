// env.d.ts – Tells TypeScript that window.ibis exists (it comes from src/preload).
import type { IbisApi } from "../../shared/types.ts";

declare global {
  interface Window {
    ibis: IbisApi;
  }
}
