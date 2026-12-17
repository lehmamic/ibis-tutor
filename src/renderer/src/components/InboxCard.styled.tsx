import { keyframes, styled } from 'next-yak';

import { STEP_ROW } from '../theme/breakpoints.ts';

export const turn = keyframes`
  to {
    transform: rotate(360deg);
  }
`;

export const Cards = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
`;

export const Card = styled.article<{ $color: string; $settled: boolean }>`
  container-type: inline-size;
  position: relative;
  border-radius: var(--step-radius);
  background: var(--sheet);
  border: 1px solid var(--line);
  box-shadow: var(--shadow-1);
  overflow: hidden;
  transition:
    border-color var(--dur) var(--ease-out),
    box-shadow var(--dur) var(--ease-out);
  &:hover {
    border-color: color-mix(in srgb, ${({ $color }) => $color} 45%, var(--line));
    box-shadow: var(--card-shadow);
  }
  &::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--step-accent);
    background: ${({ $color }) => $color};
    opacity: ${({ $settled }) => ($settled ? 'var(--step-done-opacity)' : 1)};
  }
`;

export const Head = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: var(--space-1) var(--space-3);
  padding: var(--step-pad);
`;

export const Tile = styled.span<{ $color: string }>`
  display: grid;
  place-items: center;
  width: var(--tile-size);
  height: var(--tile-size);
  border-radius: var(--radius-md);
  color: ${({ $color }) => $color};
  background: color-mix(in srgb, ${({ $color }) => $color} 14%, var(--sheet));
  border: 1px solid color-mix(in srgb, ${({ $color }) => $color} 28%, transparent);
`;

export const Main = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-0-5);
  min-width: 0;
  padding-top: var(--space-0-5);
  h3 {
    font-size: var(--text-md);
    font-weight: 700;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
`;

export const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-0-5) var(--space-3);
  color: var(--muted);
  font-size: var(--text-sm);
  > span {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }
`;

export const Side = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  min-height: var(--tile-size);
`;

export const StatusPill = styled.span`
  display: inline-flex;
  .spin {
    animation: ${turn} var(--inbox-spin) linear infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
`;

export const Toggle = styled.button`
  display: grid;
  place-items: center;
  width: var(--hit);
  height: var(--hit);
  margin: calc(-1 * var(--space-1)) calc(-1 * var(--space-2)) calc(-1 * var(--space-1)) 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition:
    background-color var(--dur-fast) var(--ease-out),
    color var(--dur-fast) var(--ease-out);
  svg {
    transition: transform var(--dur-fast) var(--ease-out);
  }
  &:hover {
    background: var(--blue-soft);
    color: var(--ink);
  }
  &[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }
`;

export const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
  padding: 0 var(--space-4) var(--space-3) calc(var(--space-4) + var(--step-accent));
  @container (width >= ${STEP_ROW}px) {
    padding-left: calc(var(--space-4) + var(--step-accent) + var(--inbox-indent));
  }
  > p {
    line-height: 1.5;
  }
`;

export const Footer = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  padding: var(--space-2-5) var(--space-4) var(--space-2-5) calc(var(--space-4) + var(--step-accent));
  border-top: 1px solid var(--line);
  background: var(--inbox-foot-bg);
  @container (width < ${STEP_ROW}px) {
    justify-content: flex-start;
  }
`;
