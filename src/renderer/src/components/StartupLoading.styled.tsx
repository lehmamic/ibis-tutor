import { keyframes, styled } from 'next-yak';

const appear = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

export const Screen = styled.div`
  min-height: 100vh;
  display: grid;
  place-items: center;
`;

export const Mark = styled.div<{ $delayMs: number }>`
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  color: var(--muted);
  font: 500 var(--text-md) var(--font-body);
  /* Why the delay: a start that is ready almost at once should not flash a loading text. It counts from the page start
     and may be negative, so React takes over the mark from index.html at the same point of its fade. */
  opacity: 0;
  animation: ${appear} var(--dur) var(--ease-out) forwards;
  animation-delay: ${({ $delayMs }) => `${$delayMs}ms`};
  @media (prefers-reduced-motion: reduce) {
    animation-duration: 1ms;
  }
`;
