// Fold.tsx – A list you can fold open and closed, with a fixed heading and how many entries it has.
//
//   <Fold label="Was kommt dran" count={5}>…</Fold>   → «› Was kommt dran (5)»
//
// The heading never changes, open or closed. Used for the topics of a goal and of a plan step.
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

// open: only how it starts. After that the kid decides (a later change of the prop does not close it).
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
