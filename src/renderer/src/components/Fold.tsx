import { styled } from 'next-yak';
import { type ReactNode, useState } from 'react';

import { ChevronRight, Icon } from './Icon.tsx';

const Box = styled.details`
  font-size: var(--text-sm);
  > summary {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    width: fit-content;
    padding: var(--space-0-5) var(--space-2) var(--space-0-5) var(--space-1);
    margin-left: calc(-1 * var(--space-1));
    border-radius: var(--radius-sm);
    list-style: none;
    cursor: pointer;
    color: var(--muted);
    font-weight: 600;
    transition:
      background-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out);
  }
  > summary::-webkit-details-marker {
    display: none;
  }
  > summary svg {
    transition: transform var(--dur-fast) var(--ease-out);
  }
  > summary:hover {
    background: var(--blue-soft);
    color: var(--ink);
  }
  &[open] > summary {
    margin-bottom: var(--space-1);
  }
  &[open] > summary svg {
    transform: rotate(90deg);
  }
`;

// Why: `open` is only the initial state; after that the kid decides, a later prop change does not close it.
export function Fold({
  label,
  count,
  open,
  children,
}: {
  label: string;
  count: number;
  open?: boolean;
  children: ReactNode;
}) {
  const [startOpen] = useState(!!open);
  return (
    <Box open={startOpen || undefined}>
      <summary>
        <Icon of={ChevronRight} size={16} />
        {label} ({count})
      </summary>
      {children}
    </Box>
  );
}
