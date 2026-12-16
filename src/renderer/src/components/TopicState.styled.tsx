import { styled } from 'next-yak';

export const StateTrack = styled.div`
  display: flex;
  height: var(--bar-h);
  border-radius: var(--radius-full);
  overflow: hidden;
  background: var(--state-new);
  > i {
    display: block;
    height: 100%;
    transition: width var(--dur) var(--ease-out);
  }
  > i[data-state='secure'] {
    background: var(--state-secure);
  }
  > i[data-state='progress'] {
    background: var(--state-progress);
  }
  @media (prefers-reduced-motion: reduce) {
    > i {
      transition: none;
    }
  }
`;

export const Legend = styled.ul`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1-5) var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--text-sm);
  color: var(--muted);
  li {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
  }
  b {
    color: var(--ink);
  }
`;

export const Swatch = styled.span<{ $state: 'new' | 'progress' | 'secure' }>`
  width: var(--state-swatch);
  height: var(--state-swatch);
  border-radius: var(--radius-full);
  flex: none;
  background: ${({ $state }) =>
    $state === 'secure' ? 'var(--state-secure)' : $state === 'progress' ? 'var(--state-progress)' : 'var(--state-new)'};
`;

export const Boxes = styled.ol`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(var(--box-col-min), 1fr));
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
  li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    font-size: var(--text-sm);
    color: var(--muted);
  }
  b {
    color: var(--ink);
  }
`;

export const BoxColumn = styled.span`
  display: flex;
  align-items: flex-end;
  width: 100%;
  height: var(--box-col-h);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--line) 70%, transparent);
  overflow: hidden;
  > i {
    display: block;
    width: 100%;
    background: var(--state-progress);
  }
  &[data-secure] > i {
    background: var(--state-secure);
  }
`;
