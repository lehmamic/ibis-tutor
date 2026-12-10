// Menu.tsx – A small «…» menu for the rare actions of a card (skip, move, print).
//
//   <Menu label="Mehr zu Raketenübung" items={[{ label: "Überspringen", icon: SkipForward, onSelect: skip }]} />
//
// It uses the same popover as Select and DatePicker: it lies above everything and closes with
// Escape or a click outside. Keyboard: the arrow keys move between the entries, Enter chooses.
import type { LucideIcon } from 'lucide-react';
import { styled } from 'next-yak';
import { type KeyboardEvent, useEffect, useRef } from 'react';

import { Icon, MoreHorizontal } from './Icon.tsx';
import { PopoverPanel, usePopover } from './Popover.styled.tsx';

export type MenuItem = { label: string; icon: LucideIcon; onSelect: () => void | Promise<unknown>; disabled?: boolean };

export const IconButton = styled.button`
  display: grid;
  place-items: center;
  flex: none;
  width: var(--hit);
  height: var(--hit);
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--muted);
  transition:
    border-color var(--dur-fast) var(--ease-out),
    background-color var(--dur-fast) var(--ease-out),
    color var(--dur-fast) var(--ease-out);
  &:hover:not(:disabled),
  &[aria-expanded='true'] {
    border-color: var(--blue);
    color: var(--blue);
    background: var(--blue-soft);
  }
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

const Panel = styled(PopoverPanel)`
  left: auto;
  right: anchor(right);
  min-width: var(--menu-min);
  position-try-fallbacks: flip-block;
`;

const Entry = styled.button`
  display: flex;
  align-items: center;
  gap: var(--space-2-5);
  width: 100%;
  padding: var(--option-pad);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink);
  font: 500 var(--text-sm) var(--font-body);
  text-align: left;
  white-space: nowrap;
  svg {
    color: var(--muted);
  }
  &:hover:not(:disabled),
  &:focus-visible {
    background: var(--blue-soft);
    box-shadow: none;
  }
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const button = useRef<HTMLButtonElement>(null);
  const pop = usePopover(button);
  const entries = () => [
    ...(pop.panel.ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []),
  ];
  // When it opens, the first entry gets the focus
  useEffect(() => {
    if (pop.open) entries()[0]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the menu opens
  }, [pop.open]);
  const move = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = entries();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
  };
  return (
    <>
      <IconButton
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={pop.open}
        {...pop.field}
      >
        <Icon of={MoreHorizontal} size={18} />
      </IconButton>
      <Panel {...pop.panel} role="menu" onKeyDown={move}>
        {items.map((item) => (
          <Entry
            key={item.label}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              pop.hide();
              void item.onSelect();
            }}
          >
            <Icon of={item.icon} size={16} /> {item.label}
          </Entry>
        ))}
      </Panel>
    </>
  );
}
