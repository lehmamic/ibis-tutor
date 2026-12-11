import { ibis } from '../store.tsx';

type StartupMark = 'firstPaint' | 'dataLoaded';

const sent = new Set<StartupMark>();

export function markStartupOnce(mark: StartupMark): void {
  if (sent.has(mark)) return;
  sent.add(mark);
  requestAnimationFrame(() => void ibis.markStartup(mark));
}
