import type { LucideIcon } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef } from 'react';

import { Icon } from '../components/Icon.tsx';
import { ContextEntry, ContextPanel } from './logViewer.styled.tsx';

export type ContextItem = { label: string; icon: LucideIcon; onSelect: () => void };

type Props = { at: { x: number; y: number }; items: ContextItem[]; onClose: () => void };

export function LogContextMenu({ at, items, onClose }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = panel.current!;
    el.querySelector('button')?.focus();
    const box = el.getBoundingClientRect();
    el.style.left = `${Math.min(at.x, window.innerWidth - box.width)}px`;
    el.style.top = `${Math.min(at.y, window.innerHeight - box.height)}px`;
    const outside = (e: Event) => {
      if (!el.contains(e.target as Node)) onClose();
    };
    window.addEventListener('mousedown', outside, true);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('mousedown', outside, true);
      window.removeEventListener('blur', onClose);
    };
  }, [at, onClose]);
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return onClose();
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...panel.current!.querySelectorAll('button')];
    const now = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(now + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
  };
  return (
    <ContextPanel ref={panel} role="menu" onKeyDown={keys} style={{ left: at.x, top: at.y }}>
      {items.map((item) => (
        <ContextEntry
          key={item.label}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            item.onSelect();
          }}
        >
          <Icon of={item.icon} size={16} />
          {item.label}
        </ContextEntry>
      ))}
    </ContextPanel>
  );
}
