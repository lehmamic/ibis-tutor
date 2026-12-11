import { keyframes, styled } from 'next-yak';

// Why: @keyframes must not be inside a styled block: CSS ignores them there.
const spin = keyframes`
  to { transform: rotate(360deg); }
`;

export const StepList = styled.ol`
  list-style: none;
  padding: 0;
  margin: var(--space-1) 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
  font-size: var(--text-sm);
  color: var(--muted);
  li {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }
  li[data-state='done'] {
    color: var(--good);
  }
  li[data-state='running'] {
    color: var(--ink);
    font-weight: 600;
  }
  li[data-state='running'] .icon {
    color: var(--orange);
    animation: ${spin} 1.2s linear infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    li[data-state='running'] .icon {
      animation: none;
    }
  }
`;

export const Status = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  font-size: var(--text-sm);
  time {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
`;
