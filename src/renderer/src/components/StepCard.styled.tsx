// StepCard.styled.tsx – How a step of the plan looks: one compact row.
//
//   [tile]  title                                  [start buttons] [✓] [⋯]
//           Mathe · Üben · 15 Min. · Di, 1. Dez
//           › Darum geht es (5)                     (opens the full list)
//
// The card measures its own width (container query): when it is narrow, the buttons move into
// a second row below the text instead of squeezing it.
import { styled } from 'next-yak';

import { STEP_ROW } from '../theme/breakpoints.ts';

export const Card = styled.article<{ $color: string; $done: boolean; $focus?: boolean }>`
  container-type: inline-size;
  position: relative;
  border-radius: var(--step-radius);
  background: var(--sheet);
  border: 1px solid ${({ $focus }) => ($focus ? 'var(--orange)' : 'var(--line)')};
  box-shadow: ${({ $focus }) => ($focus ? '0 0 0 3px var(--orange-soft), var(--shadow-1)' : 'var(--shadow-1)')};
  opacity: ${({ $done }) => ($done ? 'var(--step-done-opacity)' : 1)};
  overflow: hidden;
  transition:
    border-color var(--dur) var(--ease-out),
    box-shadow var(--dur) var(--ease-out);
  &:hover {
    border-color: color-mix(in srgb, ${({ $color }) => $color} 45%, var(--line));
    box-shadow: var(--card-shadow);
  }
  /* a thin bar in the subject's colour on the left */
  &::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--step-accent);
    background: ${({ $color }) => $color};
  }
  &[data-done='true'] h3 {
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }
`;

export const Layout = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  /* the buttons get a row of their own only when there are any (no empty row with a gap) */
  gap: var(--space-2-5) var(--space-3);
  align-items: start;
  padding: var(--step-pad);
  @container (width >= ${STEP_ROW}px) {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
`;

// The kind of step as an icon on a tile in the subject's colour.
export const Tile = styled.span<{ $color: string }>`
  grid-row: 1;
  grid-column: 1;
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
  grid-row: 1;
  grid-column: 2;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  h3 {
    font-size: var(--text-md);
    font-weight: 700;
    line-height: 1.3;
  }
`;

// One line of facts, each with its own little icon. It wraps between the facts, never inside one.
export const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  color: var(--muted);
  font-size: var(--text-sm);
  > span {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    white-space: nowrap;
  }
  > span[data-late='true'] {
    color: var(--orange);
    font-weight: 600;
  }
`;

export const FocusList = styled.ul<{ $color: string }>`
  list-style: none;
  margin: 0;
  padding: 0 var(--space-2);
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  font-size: var(--text-sm);
  line-height: 1.4;
  li {
    display: grid;
    grid-template-columns: var(--dot-size) 1fr;
    gap: var(--space-1-5);
    align-items: baseline;
  }
  li::before {
    content: '';
    width: var(--step-bullet);
    height: var(--step-bullet);
    border-radius: var(--radius-full);
    background: ${({ $color }) => $color};
    transform: translateY(calc(-1 * var(--space-0-5)));
  }
`;

// The buttons on the right (or in a row below the text when the card is narrow).
export const Side = styled.div`
  grid-column: 1 / -1;
  @container (width >= ${STEP_ROW}px) {
    grid-row: 1;
    grid-column: 3;
  }
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  align-self: center;
  > label {
    display: inline-flex;
  }
  button,
  label > span {
    min-height: var(--hit);
  }
  @container (width < ${STEP_ROW}px) {
    justify-content: flex-start;
    padding-left: calc(var(--tile-size) + var(--space-3));
    > div:last-child {
      margin-left: auto;
    }
  }
`;

// The round tick and the … menu always stay together.
export const Round = styled.div`
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: var(--space-2);
  &:empty {
    display: none;
  }
`;

// The round tick: «erledigt».
export const Done = styled.button`
  display: grid;
  place-items: center;
  flex: none;
  width: var(--hit);
  height: var(--hit);
  border-radius: var(--radius-full);
  border: var(--step-tick-border) solid var(--line-strong);
  background: var(--sheet);
  color: var(--line-strong);
  transition:
    border-color var(--dur-fast) var(--ease-out),
    background-color var(--dur-fast) var(--ease-out),
    color var(--dur-fast) var(--ease-out),
    transform var(--dur-fast) var(--ease-out);
  &:hover:not(:disabled) {
    border-color: var(--good);
    color: var(--good);
    background: var(--good-soft);
  }
  &:active:not(:disabled) {
    transform: scale(var(--step-tick-press));
  }
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
  &[aria-pressed='true'] {
    border-color: var(--good);
    background: var(--good);
    color: var(--on-blue);
  }
`;

export const Move = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-1);
`;
