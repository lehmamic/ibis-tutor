import type { KeyboardEvent } from 'react';

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

// Why arrows: the keys are one stop for Tab, so the button after them stays one press away.
export function moveBetweenKeys(e: KeyboardEvent<HTMLElement>): void {
  const step = STEP[e.key];
  if (!step) return;
  const keys = [...e.currentTarget.querySelectorAll('button')];
  const at = keys.indexOf(document.activeElement as HTMLButtonElement);
  if (at < 0) return;
  e.preventDefault();
  const next = keys[(at + step + keys.length) % keys.length];
  keys.forEach((key) => (key.tabIndex = key === next ? 0 : -1));
  next.focus();
}
