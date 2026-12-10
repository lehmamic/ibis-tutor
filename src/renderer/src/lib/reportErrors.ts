import type { RendererErrorKind } from '../../../shared/contracts/inputs.ts';
import { ibis } from '../store.tsx';

const shapeOf = (kind: RendererErrorKind, reason: unknown) => {
  const error = reason instanceof Error ? reason : null;
  return {
    kind,
    name: error?.name ?? 'Error',
    message: error ? error.message : String(reason),
    stack: error?.stack,
  };
};

export function reportError(kind: RendererErrorKind, reason: unknown): void {
  void ibis.reportError(shapeOf(kind, reason)).catch(() => {
    // Why silent: the log itself is not reachable; there is nowhere else to report to.
  });
}

export function reportUncaughtErrors(): void {
  window.addEventListener('error', (event) => reportError('error', event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => reportError('unhandledrejection', event.reason));
}
